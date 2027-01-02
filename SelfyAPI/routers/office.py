"""Office & Career router — all workday actions, salary bumps, applying & resigning via selfy_engine."""

from fastapi import BackgroundTasks
from pydantic import BaseModel
import selfy_engine

from SelfyAPI.dependencies import OwnedCharDep, SessionDep, UnblockedFreeOwnedCharDep
from SelfyAPI.routers.actions import make_action_router
from SelfyAPI.services.engine_bridge import build_context, commit_engine_result

router = make_action_router("office", "office")


class JobApplyBody(BaseModel):
    job_id: str


@router.get("/{char_id}/status")
def office_status(char: OwnedCharDep, session: SessionDep):
    return selfy_engine.get_career_status(build_context(char, session))


@router.post("/{char_id}/apply")
async def apply_job(
    body: JobApplyBody,
    char: UnblockedFreeOwnedCharDep,
    session: SessionDep,
    bg_tasks: BackgroundTasks,
):
    result = selfy_engine.apply_job(build_context(char, session), body.job_id)
    return await commit_engine_result(result, char, session, bg_tasks)


@router.post("/{char_id}/resign")
async def resign_job(
    char: UnblockedFreeOwnedCharDep,
    session: SessionDep,
    bg_tasks: BackgroundTasks,
):
    result = selfy_engine.resign_job(build_context(char, session))
    return await commit_engine_result(result, char, session, bg_tasks)
