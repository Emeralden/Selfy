import asyncio
import json
import random
from urllib.parse import parse_qs, urlparse

from sqlmodel import select

from SelfyAPI.cache import redis_client
from SelfyAPI.constants import CURRENT_COHORT_TAG
from SelfyAPI.dependencies import SessionDep
from SelfyAPI.models.character import Character, Gender
from SelfyAPI.models.npc import NPC, NPCRole
from SelfyAPI.services.naming import generate_names_batch_async
from SelfyAPI.services.npc_spawn_config import get_spawn_config


async def _redis_smembers(key: str) -> set[str]:
    try:
        raw = await redis_client.smembers(key)
        return {
            item.decode("utf-8") if isinstance(item, bytes) else str(item)
            for item in (raw or ())
        }
    except Exception:
        return set()


async def _redis_sadd(key: str, values: list[str]) -> None:
    if not values:
        return
    try:
        await redis_client.sadd(key, *values)
    except Exception:
        pass


def _pending_deleted_npcs(char_id, session) -> list[NPC]:
    """Read NPCs staged for deletion earlier in this session before autoflush hides them."""
    return [
        obj for obj in list(getattr(session, "deleted", ()) or ())
        if isinstance(obj, NPC) and obj.char_id == char_id
    ]


def _extract_avatar_combo(url: str | None) -> str | None:
    """Extract normalized 'skin|top|hair' key from a Figma render or DiceBear URL."""
    if not url:
        return None
    try:
        qs = parse_qs(urlparse(url).query)
        if "traits" in qs and qs["traits"]:
            traits = json.loads(qs["traits"][0])
        else:
            traits = {k: v[0] for k, v in qs.items() if v}
        skin = str(traits.get("skinColor", "")).lstrip("#")
        top = str(traits.get("top", ""))
        hair = str(traits.get("hairColor", "")).lstrip("#")
        if skin and top and hair:
            return f"{skin}|{top}|{hair}".lower()
    except (ValueError, TypeError, json.JSONDecodeError):
        pass
    return None


async def _collect_cohort_exclusions(char: Character, session) -> tuple[list[str], list[str], list[str]]:
    """Gather name (full & first) + avatar combo exclusions in one DB/Redis pass.

    Inspects pending `session.deleted` BEFORE `session.exec()` autoflushes deletes.
    """
    full_names: set[str] = {f"{char.first_name} {char.last_name}"}
    first_names: set[str] = {char.first_name}
    avatar_combos: set[str] = set()
    legacy_names: list[str] = []
    legacy_avatars: list[str] = []

    char_combo = _extract_avatar_combo(char.avatar_url)
    if char_combo:
        avatar_combos.add(char_combo)

    for obj in _pending_deleted_npcs(char.id, session):
        full = f"{obj.first_name} {obj.last_name}"
        full_names.add(full)
        first_names.add(obj.first_name)
        legacy_names.append(full)
        combo = _extract_avatar_combo(obj.avatar_url)
        if combo:
            avatar_combos.add(combo)
            legacy_avatars.append(combo)

    for first, last, url in session.exec(
        select(NPC.first_name, NPC.last_name, NPC.avatar_url).where(NPC.char_id == char.id)
    ).all():
        full_names.add(f"{first} {last}")
        first_names.add(first)
        combo = _extract_avatar_combo(url)
        if combo:
            avatar_combos.add(combo)

    cached_names, cached_avatars = await asyncio.gather(
        _redis_smembers(f"used_names:{char.id}"),
        _redis_smembers(f"used_avatars:{char.id}"),
    )
    for full in cached_names:
        full_names.add(full)
        first_tok = full.split(" ", 1)[0]
        if first_tok:
            first_names.add(first_tok)
    avatar_combos.update(cached_avatars)

    await asyncio.gather(
        _redis_sadd(f"used_names:{char.id}", legacy_names),
        _redis_sadd(f"used_avatars:{char.id}", legacy_avatars),
    )
    return list(full_names), list(first_names), list(avatar_combos)




async def assign_batch_avatars(
    char: Character,
    npcs: list[NPC],
    exclude_combos: list[str],
    session,
) -> list[str]:
    """Generate unique batch avatars via selfy-engine and attach them to `npcs`."""
    if not npcs:
        return []

    from SelfyAPI.services.engine import client as engine

    avatar_payloads = [
        {
            "first_name": n.first_name,
            "id": str(n.id),
            "age": n.age,
            "gender": n.gender.value if hasattr(n.gender, "value") else str(n.gender),
            "state": char.state,
        }
        for n in npcs
    ]
    batch_res = await engine.resolve("script.avatar_batch", {
        "items": avatar_payloads,
        "exclude_combos": exclude_combos,
    })

    new_combos: list[str] = []
    for npc, result in zip(npcs, batch_res.get("avatars", [])):
        if result.get("avatar_url"):
            npc.avatar_url = result["avatar_url"]
        if result.get("avatar_combo"):
            new_combos.append(result["avatar_combo"])
        session.add(npc)
    return new_combos


async def spawn_extended(char: Character, session: SessionDep, commit: bool = True):
    cfg = await get_spawn_config()
    aunt_cfg = cfg.get("nosy_aunt", {"min_age": 25, "max_age": 40})

    archetypes = [
        {"role": NPCRole.COUSIN, "resentment": 70, "temperament": 30, "affection": 35,
         "age": random.randint(char.age - 1, char.age + 1), "gender": char.gender, "is_significant": True},
        {"role": NPCRole.AUNT, "affection": 30, "respect": 60,
         "age": random.randint(aunt_cfg["min_age"], aunt_cfg["max_age"]), "gender": "Female", "is_significant": True},
    ]

    genders = [a["gender"].value if hasattr(a["gender"], "value") else str(a["gender"]) for a in archetypes]
    exclude_full, exclude_first, exclude_combos = await _collect_cohort_exclusions(char, session)
    names = await generate_names_batch_async(
        genders, char.country, char.state,
        exclude_full=exclude_full, exclude_first=exclude_first,
    )

    npcs: list[NPC] = []
    for archetype, (first_name, last_name) in zip(archetypes, names):
        archetype["gender"] = Gender(archetype["gender"])
        npcs.append(NPC(first_name=first_name, last_name=last_name, char_id=char.id, **archetype))

    new_combos = await assign_batch_avatars(char, npcs, exclude_combos, session)
    await asyncio.gather(
        _redis_sadd(f"used_names:{char.id}", [f"{f} {l}" for f, l in names]),
        _redis_sadd(f"used_avatars:{char.id}", new_combos),
    )

    if commit:
        session.commit()


async def _spawn_baby(
    char: Character,
    session: SessionDep,
    roll_res: dict,
    role: NPCRole,
    commit: bool = False,
) -> NPC:
    """Create a newborn NPC (Sibling or Child) with unique first name + avatar."""
    gender = roll_res["gender"]
    exclude_full, exclude_first, exclude_combos = await _collect_cohort_exclusions(char, session)
    names = await generate_names_batch_async(
        [gender], char.country, char.state,
        exclude_full=exclude_full, exclude_first=exclude_first,
    )
    first_name = names[0][0]
    baby = NPC(
        first_name=first_name,
        last_name=char.last_name,
        age=0,
        gender=Gender(gender),
        role=role,
        char_id=char.id,
        is_significant=True,
        **roll_res.get("initial_stats", {}),
    )
    new_combos = await assign_batch_avatars(char, [baby], exclude_combos, session)
    await asyncio.gather(
        _redis_sadd(f"used_names:{char.id}", [f"{first_name} {char.last_name}"]),
        _redis_sadd(f"used_avatars:{char.id}", new_combos),
    )
    if commit:
        session.commit()
    return baby


async def spawn_sibling(
    char: Character,
    session: SessionDep,
    roll_res: dict,
    commit: bool = False,
) -> NPC:
    """Create a newborn Sibling NPC with unique first name + avatar."""
    return await _spawn_baby(char, session, roll_res, NPCRole.SIBLING, commit=commit)


async def spawn_child(
    char: Character,
    session: SessionDep,
    roll_res: dict,
    commit: bool = False,
) -> NPC:
    """Create a newborn Child NPC with unique first name + avatar."""
    return await _spawn_baby(char, session, roll_res, NPCRole.CHILD, commit=commit)


async def spawn_adult_npc(
    char: Character,
    session: SessionDep,
    roll_res: dict,
    commit: bool = False,
) -> NPC:
    """Create an adult Friend or Rishta Partner NPC with unique name + avatar."""
    gender = roll_res["gender"]
    exclude_full, exclude_first, exclude_combos = await _collect_cohort_exclusions(char, session)
    names = await generate_names_batch_async(
        [gender], char.country, char.state,
        exclude_full=exclude_full, exclude_first=exclude_first,
    )
    first_name, last_name = names[0]
    if roll_res.get("same_surname"):
        last_name = char.last_name

    npc = NPC(
        first_name=first_name,
        last_name=last_name,
        age=int(roll_res["age"]),
        gender=Gender(gender),
        role=NPCRole(roll_res["role"]),
        char_id=char.id,
        is_significant=bool(roll_res.get("is_significant", True)),
        **roll_res.get("initial_stats", {}),
    )
    new_combos = await assign_batch_avatars(char, [npc], exclude_combos, session)
    await asyncio.gather(
        _redis_sadd(f"used_names:{char.id}", [f"{first_name} {last_name}"]),
        _redis_sadd(f"used_avatars:{char.id}", new_combos),
    )
    if commit:
        session.commit()
    return npc


async def spawn_school_cohort(char: Character, session: SessionDep, num_kids: int, commit: bool = True):
    cfg = await get_spawn_config()
    teacher_cfg = cfg.get("teacher", {"min_age": 25, "max_age": 50})
    spread = cfg.get("school_cohort", {}).get("kid_age_spread", 1)

    genders = [random.choice(["Male", "Female"]) for _ in range(num_kids + 1)]  # +1 for teacher
    ages_kids   = [random.randint(char.age - spread, char.age + spread) for _ in range(num_kids)]
    age_teacher = random.randint(teacher_cfg["min_age"], teacher_cfg["max_age"])

    exclude_full, exclude_first, exclude_combos = await _collect_cohort_exclusions(char, session)
    names = await generate_names_batch_async(
        genders, char.country, char.state,
        exclude_full=exclude_full, exclude_first=exclude_first,
    )

    # Build NPC objects so we have IDs for avatar seeds
    npcs: list[NPC] = []
    for i in range(num_kids):
        first_name, last_name = names[i]
        npcs.append(NPC(
            first_name=first_name,
            last_name=last_name,
            age=ages_kids[i],
            gender=genders[i],
            role=NPCRole.CLASSMATE,
            char_id=char.id,
            tags=[CURRENT_COHORT_TAG],
        ))

    first_name, last_name = names[-1]
    teacher = NPC(
        first_name=first_name,
        last_name=last_name,
        age=age_teacher,
        gender=genders[-1],
        role=NPCRole.TEACHER,
        char_id=char.id,
    )
    npcs.append(teacher)

    # Generate avatars in one batch with two-tier (skin + hairstyle + hair color) exclusion
    new_combos = await assign_batch_avatars(char, npcs, exclude_combos, session)
    await asyncio.gather(
        _redis_sadd(f"used_names:{char.id}", [f"{f} {l}" for f, l in names]),
        _redis_sadd(f"used_avatars:{char.id}", new_combos),
    )

    if commit:
        session.commit()


async def _spawn_baby(
    char: Character,
    session: SessionDep,
    roll_res: dict,
    role: NPCRole,
    commit: bool = False,
) -> NPC:
    """Create a newborn NPC (Sibling or Child) with unique first name + avatar."""
    gender = roll_res["gender"]
    exclude_full, exclude_first, exclude_combos = await _collect_cohort_exclusions(char, session)
    names = await generate_names_batch_async(
        [gender], char.country, char.state,
        exclude_full=exclude_full, exclude_first=exclude_first,
    )
    first_name = names[0][0]
    baby = NPC(
        first_name=first_name,
        last_name=char.last_name,
        age=0,
        gender=Gender(gender),
        role=role,
        char_id=char.id,
        is_significant=True,
        **roll_res.get("initial_stats", {}),
    )
    new_combos = await assign_batch_avatars(char, [baby], exclude_combos, session)
    await asyncio.gather(
        _redis_sadd(f"used_names:{char.id}", [f"{first_name} {char.last_name}"]),
        _redis_sadd(f"used_avatars:{char.id}", new_combos),
    )
    if commit:
        session.commit()
    return baby


async def spawn_sibling(
    char: Character,
    session: SessionDep,
    roll_res: dict,
    commit: bool = False,
) -> NPC:
    """Create a newborn Sibling NPC with unique first name + avatar."""
    return await _spawn_baby(char, session, roll_res, NPCRole.SIBLING, commit=commit)


async def spawn_child(
    char: Character,
    session: SessionDep,
    roll_res: dict,
    commit: bool = False,
) -> NPC:
    """Create a newborn Child NPC with unique first name + avatar."""
    return await _spawn_baby(char, session, roll_res, NPCRole.CHILD, commit=commit)


async def spawn_adult_npc(
    char: Character,
    session: SessionDep,
    roll_res: dict,
    commit: bool = False,
) -> NPC:
    """Create an adult Friend or Rishta Partner NPC with unique name + avatar."""
    gender = roll_res["gender"]
    exclude_full, exclude_first, exclude_combos = await _collect_cohort_exclusions(char, session)
    names = await generate_names_batch_async(
        [gender], char.country, char.state,
        exclude_full=exclude_full, exclude_first=exclude_first,
    )
    first_name, last_name = names[0]
    if roll_res.get("same_surname"):
        last_name = char.last_name

    npc = NPC(
        first_name=first_name,
        last_name=last_name,
        age=int(roll_res["age"]),
        gender=Gender(gender),
        role=NPCRole(roll_res["role"]),
        char_id=char.id,
        is_significant=bool(roll_res.get("is_significant", True)),
        **roll_res.get("initial_stats", {}),
    )
    new_combos = await assign_batch_avatars(char, [npc], exclude_combos, session)
    await asyncio.gather(
        _redis_sadd(f"used_names:{char.id}", [f"{first_name} {last_name}"]),
        _redis_sadd(f"used_avatars:{char.id}", new_combos),
    )
    if commit:
        session.commit()
    return npc


def purge_npcs(char: Character, session: SessionDep, commit: bool = True):
    query = select(NPC).where(
        NPC.char_id == char.id,
        NPC.role.in_([NPCRole.CLASSMATE, NPCRole.TEACHER]),
        NPC.is_significant == False,
    )
    to_delete = session.exec(query).all()
    deleted_ids = {npc.id for npc in to_delete}
    for npc in to_delete:
        session.delete(npc)

    for survivor in session.exec(select(NPC).where(NPC.char_id == char.id)).all():
        if survivor.id in deleted_ids:
            continue
        if survivor.tags and CURRENT_COHORT_TAG in survivor.tags:
            survivor.tags = [t for t in survivor.tags if t != CURRENT_COHORT_TAG]
            session.add(survivor)

    if commit:
        session.commit()
