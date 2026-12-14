import uuid

from fastapi import APIRouter, BackgroundTasks, HTTPException
from pydantic import BaseModel

from SelfyAPI.dependencies import RedisDep, SessionDep
from SelfyAPI.models.event import LifeEvent
from SelfyAPI.models.npc import NPCRole
from SelfyAPI.models.skill import CharacterSkill
from SelfyAPI.routers.utils import get_char_or_404
from SelfyAPI.services.director import embed_and_save
from SelfyAPI.services.engine import client as engine
from SelfyAPI.services.rate_limiter import within_limit

router = APIRouter(prefix="/self")

_PARENTS = (NPCRole.FATHER, NPCRole.MOTHER)


class SkillActionBody(BaseModel):
    category_id: str
    option_id: str


def _log_memory(char_id: uuid.UUID, age: int, text: str, session, bg_tasks: BackgroundTasks) -> None:
    evt = LifeEvent(char_id=char_id, age=age, text=text)
    session.add(evt)
    bg_tasks.add_task(embed_and_save, evt.id)


def _find_enrolled(char, category_id: str, option_id: str) -> CharacterSkill | None:
    return next(
        (s for s in (char.skills or []) if s.category_id == category_id and s.option_id == option_id),
        None,
    )


@router.get("/{char_id}/skills")
async def get_skills(char_id: uuid.UUID, session: SessionDep):
    """Fetch skills catalog, active skills, and unlock state from selfy-engine."""
    char = get_char_or_404(session, char_id)
    active = [
        {"category_id": s.category_id, "option_id": s.option_id, "level": s.level}
        for s in (char.skills or [])
    ]
    return await engine.resolve("skills.catalog", {
        "age":           char.age,
        "active_skills": active,
    })


@router.post("/{char_id}/skills/enroll")
async def enroll_skill(
    char_id: uuid.UUID,
    body: SkillActionBody,
    session: SessionDep,
    bg_tasks: BackgroundTasks,
):
    """Enroll in a skill (asks parents for permission under 18 if alive)."""
    char = get_char_or_404(session, char_id)
    if not char.alive:
        raise HTTPException(status_code=400, detail="Character is dead.")

    parents = [n for n in (char.npcs or []) if n.alive and n.role in _PARENTS]
    parents_avg_bond = (
        sum((p.affection + p.respect) / 2 for p in parents) / len(parents)
        if parents else 0.0
    )
    active_list = char.skills or []

    res = await engine.resolve("skills.enroll", {
        "age":              char.age,
        "category_id":      body.category_id,
        "option_id":        body.option_id,
        "active_count":     len(active_list),
        "already_enrolled": _find_enrolled(char, body.category_id, body.option_id) is not None,
        "has_parents":      bool(parents),
        "parents_avg_bond": parents_avg_bond,
        "grades":           char.grades,
        "discipline":       char.discipline,
    })
    if "error" in res:
        raise HTTPException(status_code=res.get("status", 400), detail=res["error"])

    if res.get("approved"):
        session.add(CharacterSkill(
            character_id=char.id,
            category_id=body.category_id,
            option_id=body.option_id,
            level=0,
        ))

    if res.get("memory"):
        _log_memory(char.id, char.age, res["memory"], session, bg_tasks)
    session.commit()

    return {
        "approved": res.get("approved", False),
        "title":    res["title"],
        "body":     res["body"],
        "icon":     res.get("icon", "school"),
    }


@router.post("/{char_id}/skills/effort")
async def skill_effort(
    char_id: uuid.UUID,
    body: SkillActionBody,
    session: SessionDep,
    redis: RedisDep,
    bg_tasks: BackgroundTasks,
):
    """Train an enrolled skill to raise its level (rate-limited per year)."""
    char = get_char_or_404(session, char_id)
    if not char.alive:
        raise HTTPException(status_code=400, detail="Character is dead.")

    skill = _find_enrolled(char, body.category_id, body.option_id)
    if not skill:
        raise HTTPException(status_code=404, detail="Skill is not currently active.")

    res = await engine.resolve("skills.effort", {
        "category_id": body.category_id,
        "option_id":   body.option_id,
        "level":       skill.level,
        "discipline":  char.discipline,
    })
    if "error" in res:
        raise HTTPException(status_code=res.get("status", 400), detail=res["error"])

    if not await within_limit(
        redis, char_id, char.age, f"skill_effort:{body.option_id}", res["yearly_limit"]
    ):
        return {
            "ok":    False,
            "title": "Rest Up 😮‍💨",
            "body":  "You've already trained this skill enough this year. Go again next year!",
            "icon":  "bedtime",
        }

    skill.level = res["new_level"]
    session.add(skill)
    _log_memory(char.id, char.age, res["memory"], session, bg_tasks)
    session.commit()

    return {
        "ok":    True,
        "level": skill.level,
        "title": res["title"],
        "body":  res["body"],
        "icon":  res.get("icon", "bolt"),
    }


@router.post("/{char_id}/skills/drop")
async def drop_skill(
    char_id: uuid.UUID,
    body: SkillActionBody,
    session: SessionDep,
    bg_tasks: BackgroundTasks,
):
    """Drop an enrolled skill to free a slot."""
    char = get_char_or_404(session, char_id)
    if not char.alive:
        raise HTTPException(status_code=400, detail="Character is dead.")

    skill = _find_enrolled(char, body.category_id, body.option_id)
    if not skill:
        raise HTTPException(status_code=404, detail="Skill is not currently active.")

    res = await engine.resolve("skills.drop", {
        "category_id": body.category_id,
        "option_id":   body.option_id,
    })
    if "error" in res:
        raise HTTPException(status_code=res.get("status", 400), detail=res["error"])

    if skill in (char.skills or []):
        char.skills.remove(skill)
    session.delete(skill)
    _log_memory(char.id, char.age, res["memory"], session, bg_tasks)
    session.commit()

    return {
        "title": res["title"],
        "body":  res["body"],
        "icon":  res.get("icon", "remove_circle_outline"),
    }
