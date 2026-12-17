"""Participate router — extracurricular activities & club membership via selfy_engine."""

from fastapi import BackgroundTasks
import selfy_engine

from SelfyAPI.dependencies import AliveOwnedCharDep, OwnedCharDep, RedisDep, SessionDep
from SelfyAPI.routers.actions import make_action_router
from SelfyAPI.services.engine_bridge import apply_outcome, build_context

router = make_action_router("participate", "participate")


@router.get("/{char_id}/clubs")
async def list_clubs(char: OwnedCharDep, session: SessionDep):
    return selfy_engine.list_clubs(build_context(char, session))


@router.get("/{char_id}/club")
async def get_club(char: OwnedCharDep, session: SessionDep):
    return selfy_engine.get_active_club(build_context(char, session))


@router.post("/{char_id}/club/join")
async def join_club(
    club: str,
    char: AliveOwnedCharDep,
    session: SessionDep,
    redis: RedisDep,
    bg_tasks: BackgroundTasks,
):
    outcome = selfy_engine.join_club(build_context(char, session), club)
    return await apply_outcome(outcome, char, session, redis, bg_tasks)


@router.delete("/{char_id}/club/leave")
async def leave_club(
    char: AliveOwnedCharDep,
    session: SessionDep,
    redis: RedisDep,
    bg_tasks: BackgroundTasks,
):
    outcome = selfy_engine.leave_club(build_context(char, session))
    return await apply_outcome(outcome, char, session, redis, bg_tasks)
