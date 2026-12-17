import uuid

from fastapi import BackgroundTasks, HTTPException
from pydantic import BaseModel

from SelfyAPI.dependencies import SessionDep
from SelfyAPI.models.event import LifeEvent
from SelfyAPI.routers.actions import make_action_router
from SelfyAPI.routers.utils import get_char_or_404
from SelfyAPI.services.director import embed_and_save
from SelfyAPI.services.engine import client as engine


class JobApplyBody(BaseModel):
    job_id: str


async def _apply_salary_bump(response, char, _redis, stats_apply):
    """Post-resolve hook: apply percentage salary raise on successful appraisal/promotion."""
    bump = response.pop("salary_bump_pct", None)
    if stats_apply and bump and char.salary > 0:
        char.salary = int(char.salary * (1 + float(bump)))
    response["salary"] = char.salary
    return response


router = make_action_router(
    "office", "office",
    result_fields=["salary_bump_pct"],
    post_resolve=_apply_salary_bump,
)


def _log_memory(char_id: uuid.UUID, age: int, text: str, session, bg_tasks: BackgroundTasks) -> None:
    evt = LifeEvent(char_id=char_id, age=age, text=text)
    session.add(evt)
    bg_tasks.add_task(embed_and_save, evt.id)


@router.get("/{char_id}/status")
async def office_status(char_id: uuid.UUID, session: SessionDep):
    """Return current employment info and job market listings from selfy-engine."""
    char = get_char_or_404(session, char_id)
    return await engine.resolve("career.jobs", {
        "age":       char.age,
        "grades":    char.grades,
        "savvy":     char.savvy,
        "tags":      list(char.tags or []),
        "job_title": char.job_title,
        "salary":    char.salary,
    })


@router.post("/{char_id}/apply")
async def apply_job(
    char_id: uuid.UUID,
    body: JobApplyBody,
    session: SessionDep,
    bg_tasks: BackgroundTasks,
):
    """Apply for an eligible role in the job market."""
    char = get_char_or_404(session, char_id)
    if not char.alive:
        raise HTTPException(status_code=400, detail="Character is dead.")

    res = await engine.resolve("career.apply", {
        "job_id":    body.job_id,
        "age":       char.age,
        "grades":    char.grades,
        "tags":      list(char.tags or []),
        "job_title": char.job_title,
    })
    if "error" in res:
        raise HTTPException(status_code=res.get("status", 400), detail=res["error"])

    if res.get("hired"):
        char.job_title = res["job_title"]
        char.salary = res["salary"]
        session.add(char)
    _log_memory(char.id, char.age, res["memory"], session, bg_tasks)
    session.commit()

    return {"title": res["title"], "body": res["body"], "icon": res.get("icon", "work")}


@router.post("/{char_id}/resign")
async def resign_job(
    char_id: uuid.UUID,
    session: SessionDep,
    bg_tasks: BackgroundTasks,
):
    """Resign from the active job."""
    char = get_char_or_404(session, char_id)
    if not char.alive:
        raise HTTPException(status_code=400, detail="Character is dead.")

    res = await engine.resolve("career.resign", {"job_title": char.job_title, "age": char.age})
    if "error" in res:
        raise HTTPException(status_code=res.get("status", 400), detail=res["error"])

    char.job_title = None
    char.salary = 0
    session.add(char)
    _log_memory(char.id, char.age, res["memory"], session, bg_tasks)
    session.commit()

    return {"title": res["title"], "body": res["body"], "icon": res.get("icon", "door_open")}
