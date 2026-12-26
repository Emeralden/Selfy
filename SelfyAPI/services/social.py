"""NPC spawning, batch avatar/name deduplication, and cohort purging (100% Postgres + in-process engine)."""

from __future__ import annotations

import copy
import json
import random
from typing import Any
from urllib.parse import parse_qs, urlparse

from sqlmodel import select
import selfy_engine

from SelfyAPI.constants import CURRENT_COHORT_TAG
from SelfyAPI.models.character import Character, Gender
from SelfyAPI.models.npc import NPC, NPCRole


def record_used_identities(
    char: Character,
    *,
    names: list[str] | None = None,
    avatars: list[str] | None = None,
    gs: dict[str, Any] | None = None,
) -> None:
    """Persist used NPC full names and avatar combos in Character.game_state (survives cohort purges)."""
    if not names and not avatars:
        return
    target = gs if gs is not None else copy.deepcopy(char.game_state or {})
    if names:
        existing = list(target.get("used_names") or [])
        seen = set(existing)
        for n in names:
            if n and n not in seen:
                existing.append(n)
                seen.add(n)
        target["used_names"] = existing
    if avatars:
        existing_av = list(target.get("used_avatars") or [])
        seen_av = set(existing_av)
        for c in avatars:
            if c and c not in seen_av:
                existing_av.append(c)
                seen_av.add(c)
        target["used_avatars"] = existing_av
    if gs is None:
        char.game_state = target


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
        traits = (
            json.loads(qs["traits"][0])
            if ("traits" in qs and qs["traits"])
            else {k: v[0] for k, v in qs.items() if v}
        )
        skin = str(traits.get("skinColor", "")).lstrip("#")
        top = str(traits.get("top", ""))
        hair = str(traits.get("hairColor", "")).lstrip("#")
        if skin and top and hair:
            return f"{skin}|{top}|{hair}".lower()
    except (ValueError, TypeError, json.JSONDecodeError):
        pass
    return None


def collect_cohort_exclusions(
    char: Character,
    session,
    *,
    gs: dict[str, Any] | None = None,
) -> tuple[list[str], list[str], list[str]]:
    """Gather name (full & first) + avatar combo exclusions from DB + Character.game_state."""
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

    state = gs if gs is not None else (char.game_state or {})
    for full in state.get("used_names") or ():
        full_names.add(full)
        if first_tok := full.split(" ", 1)[0]:
            first_names.add(first_tok)
    avatar_combos.update(state.get("used_avatars") or ())

    record_used_identities(char, names=legacy_names, avatars=legacy_avatars, gs=gs)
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


def spawn_npcs_from_op(
    char: Character,
    session,
    op,
    *,
    gs: dict[str, Any] | None = None,
    source_npc: NPC | None = None,
) -> list[NPC]:
    """Execute any SpawnNpcOp template (school_cohort, extended, sibling, child, adult_friend, rishta)."""
    cfg = selfy_engine.get_raw_rules("npc_spawn.yaml")
    template = op.template

    if template == "school_cohort":
        return spawn_school_cohort(char, session, op.count, cfg=cfg, gs=gs, commit=False)
    if template == "extended":
        return spawn_extended(char, session, cfg=cfg, gs=gs, commit=False)

    # Single/multi NPC templates: sibling, child, adult_friend, rishta, generic (supports count > 1)
    spawn_count = max(1, int(op.count or 1))
    genders = [op.gender or random.choice(["Male", "Female"]) for _ in range(spawn_count)]
    exclude_full, exclude_first, exclude_combos = collect_cohort_exclusions(char, session, gs=gs)
    names = selfy_engine.generate_names_batch(
        genders, char.country, char.state,
        exclude_full=exclude_full, exclude_first=exclude_first,
    )
    default_role = {"sibling": "Sibling", "child": "Child", "adult_friend": "Friend"}.get(template, "Friend")
    role_val = op.role or default_role
    stats = dict(op.initial_stats or {})
    if not stats:
        if template == "sibling":
            stats = dict(cfg.get("sibling_birth", {}).get("initial_stats", {}))
        elif template == "child":
            stats = dict(cfg.get("child_birth", {}).get("initial_stats", {}))

    created: list[NPC] = []
    for (first_name, last_name), gender in zip(names, genders):
        if op.same_surname or template in ("sibling", "child"):
            last_name = char.last_name
        elif role_val == "Mother_In_Law" and source_npc is not None and source_npc.last_name:
            last_name = source_npc.last_name
        created.append(NPC(
            first_name=first_name,
            last_name=last_name,
            age=0 if op.age is None else int(op.age),
            gender=Gender(gender),
            role=NPCRole(role_val),
            char_id=char.id,
            is_significant=op.is_significant,
            tags=list(op.tags or []),
            **stats,
        ))
    new_combos = assign_batch_avatars(char, created, exclude_combos, session)
    record_used_identities(char, names=[f"{n.first_name} {n.last_name}" for n in created], avatars=new_combos, gs=gs)
    return created


def spawn_extended(
    char: Character,
    session,
    *,
    cfg: dict | None = None,
    gs: dict[str, Any] | None = None,
    commit: bool = False,
) -> list[NPC]:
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
    exclude_full, exclude_first, exclude_combos = collect_cohort_exclusions(char, session, gs=gs)
    names = selfy_engine.generate_names_batch(
        genders, char.country, char.state,
        exclude_full=exclude_full, exclude_first=exclude_first,
    )

    npcs = [
        NPC(first_name=fn, last_name=ln, char_id=char.id, **arch)
        for arch, (fn, ln) in zip(archetypes, names)
    ]
    new_combos = assign_batch_avatars(char, npcs, exclude_combos, session)
    record_used_identities(char, names=[f"{f} {l}" for f, l in names], avatars=new_combos, gs=gs)
    if commit:
        session.commit()
    return npcs


def spawn_school_cohort(
    char: Character,
    session,
    num_kids: int,
    *,
    cfg: dict | None = None,
    gs: dict[str, Any] | None = None,
    commit: bool = False,
) -> list[NPC]:
    cfg = cfg or selfy_engine.get_raw_rules("npc_spawn.yaml")
    teacher_cfg = cfg.get("teacher", {"min_age": 25, "max_age": 50})
    spread = cfg.get("school_cohort", {}).get("kid_age_spread", 1)

    stage_val = char.stage.value if hasattr(char.stage, "value") else str(char.stage)
    char_tags = set(char.tags or [])
    # Note: during stage transitions `char.stage` may already be updated OR still previous;
    # infer Exam-Prep/University cleanly from both stage and age.
    if stage_val == "Exam-Prep" or (char.age in (16, 17) and stage_val != "University"):
        ep_cfg = cfg.get("exam_prep_faculty") or {}
        if "Stream_NEET" in char_tags:
            teacher_specs = list(ep_cfg.get("neet") or [])
        else:
            teacher_specs = list(ep_cfg.get("jee") or [])
    elif stage_val == "University" or char.age >= 18:
        uni_cfg = cfg.get("university_faculty") or {}
        if "Stream_NEET" in char_tags:
            teacher_specs = list(uni_cfg.get("medical") or [])
        elif "Stream_Arts" in char_tags:
            teacher_specs = list(uni_cfg.get("arts") or [])
        else:
            teacher_specs = list(uni_cfg.get("engineering") or [])
    elif char.age >= 10:
        teacher_specs = list(cfg.get("school_teachers") or [])
    else:
        teacher_specs = [{"tag": None, "min_age": teacher_cfg["min_age"], "max_age": teacher_cfg["max_age"]}]
    if not teacher_specs:
        teacher_specs = [{"tag": None, "min_age": teacher_cfg["min_age"], "max_age": teacher_cfg["max_age"]}]

    num_teachers = len(teacher_specs)
    genders = [random.choice(["Male", "Female"]) for _ in range(num_kids + num_teachers)]
    ages_kids = [random.randint(max(1, char.age - spread), char.age + spread) for _ in range(num_kids)]

    exclude_full, exclude_first, exclude_combos = collect_cohort_exclusions(char, session, gs=gs)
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
    for idx, spec in enumerate(teacher_specs):
        pos = num_kids + idx
        lo = int(spec.get("min_age", teacher_cfg["min_age"]))
        hi = int(spec.get("max_age", teacher_cfg["max_age"]))
        t_tags = [spec["tag"]] if spec.get("tag") else []
        npcs.append(NPC(
            first_name=names[pos][0],
            last_name=names[pos][1],
            age=random.randint(lo, hi),
            gender=Gender(genders[pos]),
            role=NPCRole.TEACHER,
            char_id=char.id,
            tags=t_tags,
        ))

    new_combos = assign_batch_avatars(char, npcs, exclude_combos, session)
    record_used_identities(char, names=[f"{f} {l}" for f, l in names], avatars=new_combos, gs=gs)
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
