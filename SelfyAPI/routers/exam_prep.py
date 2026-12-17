"""Exam-Prep router — AIR rank summary & Result Day choice via selfy_engine."""

from fastapi import BackgroundTasks
import selfy_engine

from SelfyAPI.dependencies import AliveOwnedCharDep, OwnedCharDep, RedisDep, SessionDep
from SelfyAPI.routers.actions import make_action_router
from SelfyAPI.services.engine_bridge import apply_outcome, build_context

router = make_action_router("exam-prep", "exam")


@router.get("/{char_id}/rank")
async def get_rank(char: OwnedCharDep, session: SessionDep):
    return selfy_engine.get_exam_rank(build_context(char, session))


@router.post("/{char_id}/result-choice")
async def result_choice(
    choice: str,
    char: AliveOwnedCharDep,
    session: SessionDep,
    redis: RedisDep,
    bg_tasks: BackgroundTasks,
):
    outcome = selfy_engine.decide_result_day(build_context(char, session), choice)
    return await apply_outcome(outcome, char, session, redis, bg_tasks)
