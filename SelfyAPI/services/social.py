"""NPC spawning, batch avatar/name deduplication, and cohort purging (in-process engine)."""

from __future__ import annotations

import asyncio
import json
import random
from urllib.parse import parse_qs, urlparse

from sqlmodel import select
import selfy_engine

from SelfyAPI.cache import redis_client
from SelfyAPI.constants import CURRENT_COHORT_TAG
from SelfyAPI.models.character import Character, Gender
from SelfyAPI.models.npc import NPC, NPCRole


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
    return [
        obj for obj in list(getattr(session, "deleted", ()) or ())
        if isinstance(obj, NPC) and obj.char_id == char_id
    ]


def _extract_avatar_combo(url: str | None) -> str | None:
    if not url:
        return None
    try:
        qs = parse_qs(urlparse(url).query)
        traits = json.loads(qs["traits"][0]) if ("traits" in qs and qs["traits"]) else {k: v[0] for k, v in qs.items() if v}
        skin = str(traits.get("skinColor", "")).lstrip("#")
        top = str(traits.get("top", ""))
        hair = str(traits.get("hairColor", "")).lstrip("#")
        if skin and top and hair:
            return f"{skin}|{top}|{hair}".lower()
    except (ValueError, TypeError, json.JSONDecodeError):
        pass
    return None


async def collect_cohort_exclusions(char: Character, session) -> tuple[list[str], list[str], list[str]]:
    """Gather name (full & first) + avatar combo exclusions in one DB/Redis pass."""
    full_names: set[str] = {f"{char.first_name} {char.last_name}"}
    first_names: set[str] = {char.first_name}
    avatar_combos: set[str] = set()
    legacy_names: list[str] = []
    legacy_avatars: list[str] = []

    if char_combo := _extract_avatar_combo(char.avatar_url):
        avatar_combos.add(char_combo)

    for obj in _pending_deleted_npcs(char.id, session):
        full = f"{obj.first_name} {obj.last_name}"
        full_names.add(full)
        first_names.add(obj.first_name)
        legacy_names.append(full)
        if combo := _extract_avatar_combo(obj.avatar_url):
            avatar_combos.add(combo)
            legacy_avatars.append(combo)

    for first, last, url in session.exec(
        select(NPC.first_name, NPC.last_name, NPC.avatar_url).where(NPC.char_id == char.id)
    ).all():
        full_names.add(f"{first} {last}")
        first_names.add(first)
        if combo := _extract_avatar_combo(url):
            avatar_combos.add(combo)

    cached_names, cached_avatars = await asyncio.gather(
        _redis_smembers(f"used_names:{char.id}"),
        _redis_smembers(f"used_avatars:{char.id}"),
    )
    for full in cached_names:
        full_names.add(full)
        if first_tok := full.split(" ", 1)[0]:
            first_names.add(first_tok)
    avatar_combos.update(cached_avatars)

    await asyncio.gather(
        _redis_sadd(f"used_names:{char.id}", legacy_names),
        _redis_sadd(f"used_avatars:{char.id}", legacy_avatars),
    )
    return list(full_names), list(first_names), list(avatar_combos)


def assign_batch_avatars(
    char: Character,
    npcs: list[NPC],
    exclude_combos: list[str],
    session,
) -> list[str]:
    """Generate unique batch avatars in-process and attach them to `npcs`."""
    if not npcs:
        return []

    items = [
        {
            "first_name": n.first_name,
            "id": str(n.id),
            "age": n.age,
            "gender": n.gender.value if hasattr(n.gender, "value") else str(n.gender),
            "state": char.state,
        }
        for n in npcs
    ]
    avatars = selfy_engine.generate_avatar_batch(items, exclude_combos=exclude_combos)

    new_combos: list[str] = []
    for npc, res in zip(npcs, avatars):
        if res.get("avatar_url"):
            npc.avatar_url = res["avatar_url"]
        if res.get("avatar_combo"):
            new_combos.append(res["avatar_combo"])
        session.add(npc)
    return new_combos


async def spawn_npcs_from_op(char: Character, session, op) -> list[NPC]:
    """Execute any SpawnNpcOp template (school_cohort, extended, sibling, child, adult_friend, rishta)."""
    cfg = selfy_engine.get_raw_rules("npc_spawn.yaml")
    template = op.template

    if template == "school_cohort":
        return await spawn_school_cohort(char, session, op.count, cfg=cfg, commit=False)
    if template == "extended":
        return await spawn_extended(char, session, cfg=cfg, commit=False)

    # Single-NPC templates: sibling, child, adult_friend, rishta, generic
    gender = op.gender or random.choice(["Male", "Female"])
    exclude_full, exclude_first, exclude_combos = await collect_cohort_exclusions(char, session)
    names = selfy_engine.generate_names_batch(
        [gender], char.country, char.state,
        exclude_full=exclude_full, exclude_first=exclude_first,
    )
    first_name, last_name = names[0]
    if op.same_surname or template in ("sibling", "child"):
        last_name = char.last_name

    default_role = {"sibling": "Sibling", "child": "Child", "adult_friend": "Friend"}.get(template, "Friend")
    role_val = op.role or default_role
    stats = dict(op.initial_stats or {})
    if not stats:
        if template == "sibling":
            stats = dict(cfg.get("sibling_birth", {}).get("initial_stats", {}))
        elif template == "child":
            stats = dict(cfg.get("child_birth", {}).get("initial_stats", {}))

    npc = NPC(
        first_name=first_name,
        last_name=last_name,
        age=0 if op.age is None else int(op.age),
        gender=Gender(gender),
        role=NPCRole(role_val),
        char_id=char.id,
        is_significant=op.is_significant,
        tags=list(op.tags or []),
        **stats,
    )
    new_combos = assign_batch_avatars(char, [npc], exclude_combos, session)
    await asyncio.gather(
        _redis_sadd(f"used_names:{char.id}", [f"{first_name} {last_name}"]),
        _redis_sadd(f"used_avatars:{char.id}", new_combos),
    )
    return [npc]


async def spawn_extended(char: Character, session, *, cfg: dict | None = None, commit: bool = False) -> list[NPC]:
    cfg = cfg or selfy_engine.get_raw_rules("npc_spawn.yaml")
    aunt_cfg = cfg.get("nosy_aunt", {"min_age": 25, "max_age": 40})

    archetypes = [
        {
            "role": NPCRole.COUSIN, "resentment": 70, "temperament": 30, "affection": 35,
            "age": random.randint(max(1, char.age - 1), char.age + 1),
            "gender": char.gender, "is_significant": True,
        },
        {
            "role": NPCRole.AUNT, "affection": 30, "respect": 60,
            "age": random.randint(aunt_cfg["min_age"], aunt_cfg["max_age"]),
            "gender": Gender.FEMALE, "is_significant": True,
        },
    ]

    genders = [a["gender"].value for a in archetypes]
    exclude_full, exclude_first, exclude_combos = await collect_cohort_exclusions(char, session)
    names = selfy_engine.generate_names_batch(
        genders, char.country, char.state,
        exclude_full=exclude_full, exclude_first=exclude_first,
    )

    npcs = [
        NPC(first_name=fn, last_name=ln, char_id=char.id, **arch)
        for arch, (fn, ln) in zip(archetypes, names)
    ]
    new_combos = assign_batch_avatars(char, npcs, exclude_combos, session)
    await asyncio.gather(
        _redis_sadd(f"used_names:{char.id}", [f"{f} {l}" for f, l in names]),
        _redis_sadd(f"used_avatars:{char.id}", new_combos),
    )
    if commit:
        session.commit()
    return npcs


async def spawn_school_cohort(
    char: Character, session, num_kids: int, *, cfg: dict | None = None, commit: bool = False
) -> list[NPC]:
    cfg = cfg or selfy_engine.get_raw_rules("npc_spawn.yaml")
    teacher_cfg = cfg.get("teacher", {"min_age": 25, "max_age": 50})
    spread = cfg.get("school_cohort", {}).get("kid_age_spread", 1)

    genders = [random.choice(["Male", "Female"]) for _ in range(num_kids + 1)]
    ages_kids = [random.randint(max(1, char.age - spread), char.age + spread) for _ in range(num_kids)]
    age_teacher = random.randint(teacher_cfg["min_age"], teacher_cfg["max_age"])

    exclude_full, exclude_first, exclude_combos = await collect_cohort_exclusions(char, session)
    names = selfy_engine.generate_names_batch(
        genders, char.country, char.state,
        exclude_full=exclude_full, exclude_first=exclude_first,
    )

    npcs: list[NPC] = [
        NPC(
            first_name=names[i][0],
            last_name=names[i][1],
            age=ages_kids[i],
            gender=Gender(genders[i]),
            role=NPCRole.CLASSMATE,
            char_id=char.id,
            tags=[CURRENT_COHORT_TAG],
        )
        for i in range(num_kids)
    ]
    npcs.append(NPC(
        first_name=names[-1][0],
        last_name=names[-1][1],
        age=age_teacher,
        gender=Gender(genders[-1]),
        role=NPCRole.TEACHER,
        char_id=char.id,
    ))

    new_combos = assign_batch_avatars(char, npcs, exclude_combos, session)
    await asyncio.gather(
        _redis_sadd(f"used_names:{char.id}", [f"{f} {l}" for f, l in names]),
        _redis_sadd(f"used_avatars:{char.id}", new_combos),
    )
    if commit:
        session.commit()
    return npcs


def purge_npcs(
    char: Character,
    session,
    *,
    roles: list[str] | None = None,
    only_non_significant: bool = True,
    commit: bool = False,
) -> None:
    target_roles = [NPCRole(r) for r in (roles or ["Classmate", "Teacher"])]
    query = select(NPC).where(NPC.char_id == char.id, NPC.role.in_(target_roles))
    if only_non_significant:
        query = query.where(NPC.is_significant == False)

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
