"""Office & Career router — all workday actions, salary bumps, applying & resigning via selfy_engine."""

from fastapi import BackgroundTasks
from pydantic import BaseModel
import selfy_engine

from SelfyAPI.dependencies import AliveOwnedCharDep, OwnedCharDep, RedisDep, SessionDep
from SelfyAPI.routers.actions import make_action_router
from SelfyAPI.services.engine_bridge import apply_outcome, build_context

router = make_action_router("office", "office")


class JobApplyBody(BaseModel):
    job_id: str


@router.get("/{char_id}/status")
async def office_status(char: OwnedCharDep, session: SessionDep):
    return selfy_engine.get_career_status(build_context(char, session))


@router.post("/{char_id}/apply")
async def apply_job(
    body: JobApplyBody,
    char: AliveOwnedCharDep,
    session: SessionDep,
    redis: RedisDep,
    bg_tasks: BackgroundTasks,
):
    outcome = selfy_engine.apply_job(build_context(char, session), body.job_id)
    return await apply_outcome(outcome, char, session, redis, bg_tasks)


@router.post("/{char_id}/resign")
async def resign_job(
    char: AliveOwnedCharDep,
    session: SessionDep,
    redis: RedisDep,
    bg_tasks: BackgroundTasks,
):
    outcome = selfy_engine.resign_job(build_context(char, session))
    return await apply_outcome(outcome, char, session, redis, bg_tasks)
