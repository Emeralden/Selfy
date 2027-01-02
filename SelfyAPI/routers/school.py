"""School router — thin wrapper over actions_school.yaml and academics.yaml."""

from fastapi import BackgroundTasks
import selfy_engine

from SelfyAPI.dependencies import OwnedCharDep, SessionDep, UnblockedFreeOwnedCharDep
from SelfyAPI.routers.actions import make_action_router
from SelfyAPI.services.engine_bridge import build_context, commit_engine_result

router = make_action_router("school", "school")


@router.get("/{char_id}/summary")
def school_summary(char: OwnedCharDep, session: SessionDep):
    return selfy_engine.get_school_summary(build_context(char, session))


@router.delete("/{char_id}/tuition")
async def leave_tuition(
    char: UnblockedFreeOwnedCharDep,
    session: SessionDep,
    bg_tasks: BackgroundTasks,
):
    ctx = build_context(char, session)
    result = selfy_engine.resolve_phase_action("school", "leave_tuition", ctx, allow_hidden=True)
    return await commit_engine_result(result, char, session, bg_tasks)


@router.post("/{char_id}/rejoin")
async def rejoin_school(
    char: UnblockedFreeOwnedCharDep,
    session: SessionDep,
    bg_tasks: BackgroundTasks,
):
    ctx = build_context(char, session)
    result = selfy_engine.resolve_phase_action("school", "rejoin_school", ctx, allow_hidden=True)
    return await commit_engine_result(result, char, session, bg_tasks)
