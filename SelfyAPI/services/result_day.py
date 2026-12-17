"""Exam Result Day + Drop Year, university detention, and graduation launchpad.

All game rules live in selfy-engine (academics.yaml / academics.py).
This module translates engine results into DB/session mutations.
"""

from fastapi import HTTPException

from SelfyAPI.constants import DETAINED_TAG_PREFIX, EXPELLED_TAG, RESULT_PENDING_TAG
from SelfyAPI.models.character import Character, Stage
from SelfyAPI.models.npc import NPCRole
from SelfyAPI.services.engine import client as engine
from SelfyAPI.services.qualification import has_romantic_history
from SelfyAPI.services.social import purge_npcs, spawn_school_cohort

PARENTS = (NPCRole.FATHER, NPCRole.MOTHER)

_NPC_ROLE_GROUPS = {
    "parents": PARENTS,
    "aunt":    (NPCRole.AUNT,),
    "cousin":  (NPCRole.COUSIN,),
}


def _add_tag(char: Character, tag: str) -> None:
    if tag not in (char.tags or []):
        char.tags = list(char.tags or []) + [tag]


def _drop_tag(char: Character, tag: str) -> None:
    char.tags = [t for t in (char.tags or []) if t != tag]


def _bump(char: Character, deltas: dict) -> None:
    for stat, d in deltas.items():          # Character.__setattr__ clamps 0..100
        setattr(char, stat, getattr(char, stat) + d)


def _bump_npcs(char: Character, roles, deltas: dict) -> None:
    for npc in char.npcs or []:
        if npc.alive and npc.role in roles:
            for stat, d in deltas.items():
                setattr(npc, stat, max(0, min(100, getattr(npc, stat) + d)))


def _apply_npc_group_deltas(char: Character, npc_deltas: dict[str, dict]) -> None:
    for group_key, deltas in (npc_deltas or {}).items():
        roles = _NPC_ROLE_GROUPS.get(group_key)
        if roles and deltas:
            _bump_npcs(char, roles, deltas)


async def enter_university(
    char: Character,
    session,
    tier: str,
    uni_cohort_size: int = 20,
    commit: bool = False,
) -> None:
    """Lock the college tier, flip stage, replace the cohort with uni peers/faculty."""
    char.stage = Stage.UNIVERSITY
    char.university_tier = tier
    _drop_tag(char, RESULT_PENDING_TAG)
    purge_npcs(char, session, commit=False)
    await spawn_school_cohort(char, session, uni_cohort_size, commit=commit)


async def resolve_result_day(char: Character, session, log_memory) -> list[dict]:
    """Age 18 (or 19 after a drop year): resolve official AIR + tier + family reaction."""
    from SelfyAPI.constants import DROP_YEAR_TAG

    res = await engine.resolve("academics.result_day", {
        "grades":         char.grades or 50,
        "discipline":     char.discipline or 50,
        "karma":          char.karma or 50,
        "had_romance":    has_romantic_history(char, session),
        "drop_year_used": DROP_YEAR_TAG in (char.tags or []),
    })

    _apply_npc_group_deltas(char, res.get("npc_deltas", {}))
    _bump(char, res.get("stat_deltas", {}))
    for tag in res.get("tags_drop", []):
        _drop_tag(char, tag)
    for tag in res.get("tags_add", []):
        _add_tag(char, tag)

    if res.get("enter_university"):
        await enter_university(char, session, res["tier"], res.get("uni_cohort_size", 20))
    elif res.get("offer_seat"):
        char.university_tier = res["tier"]

    log_memory(res["memory"])
    return res.get("scenarios", [])


async def decide_result(char: Character, session, choice: str, log_memory) -> dict:
    """Resolve the pending Mid/Low seat: 'accept' or 'drop'."""
    res = await engine.resolve("academics.decide_result", {
        "choice": choice,
        "tier":   char.university_tier or "Low",
    })
    if "error" in res:
        raise HTTPException(status_code=res.get("status", 400), detail=res["error"])

    for tag in res.get("tags_drop", []):
        _drop_tag(char, tag)
    for tag in res.get("tags_add", []):
        _add_tag(char, tag)
    _bump(char, res.get("stat_deltas", {}))

    if res.get("enter_university"):
        await enter_university(char, session, res["tier"], res.get("uni_cohort_size", 20))
    elif res.get("clear_tier"):
        char.university_tier = None

    log_memory(res["memory"])
    return {"title": res["title"], "body": res["body"]}


async def process_university_year(char: Character, log_memory) -> list[dict]:
    """Year-end check while enrolled: detained (<35 grades) bites; 3rd = expelled."""
    detention_count = sum(1 for t in (char.tags or []) if t.startswith(DETAINED_TAG_PREFIX))
    res = await engine.resolve("academics.university_year", {
        "grades":          char.grades or 0,
        "cash":            char.cash,
        "detention_count": detention_count,
    })
    if not res.get("detained"):
        return []

    char.cash += res.get("cash_delta", 0)
    _bump(char, res.get("stat_deltas", {}))
    _apply_npc_group_deltas(char, res.get("npc_deltas", {}))
    for tag in res.get("tags_add", []):
        _add_tag(char, tag)
    if res.get("new_stage"):
        char.stage = Stage(res["new_stage"])

    if res.get("memory"):
        log_memory(res["memory"])
    return res.get("scenarios", [])


async def process_graduation(char: Character, log_memory) -> list[dict]:
    """Age 22: stamp the degree and hand out the Adult launchpad offer."""
    res = await engine.resolve("academics.graduation", {
        "tier":     char.university_tier or "Low",
        "grades":   char.grades or 0,
        "expelled": EXPELLED_TAG in (char.tags or []),
    })

    for tag in res.get("tags_add", []):
        _add_tag(char, tag)
    char.cash += res.get("cash_delta", 0)
    char.job_title = res.get("job_title")
    char.salary = int(res.get("salary", 0) or 0)
    _bump(char, res.get("stat_deltas", {}))
    _apply_npc_group_deltas(char, res.get("npc_deltas", {}))

    log_memory(res["memory"])
    return res.get("scenarios", [])
