"""Exam-Prep router — AIR rank summary & Result Day choice via selfy_engine."""

from fastapi import BackgroundTasks
import selfy_engine

from SelfyAPI.dependencies import FreeOwnedCharDep, OwnedCharDep, SessionDep
from SelfyAPI.routers.actions import make_action_router
from SelfyAPI.services.engine_bridge import build_context, commit_engine_result

router = make_action_router("exam-prep", "exam")


@router.get("/{char_id}/rank")
def get_rank(char: OwnedCharDep, session: SessionDep):
    return selfy_engine.get_exam_rank(build_context(char, session))


@router.post("/{char_id}/result-choice")
async def result_choice(
    choice: str,
    char: FreeOwnedCharDep,
    session: SessionDep,
    bg_tasks: BackgroundTasks,
):
    result = selfy_engine.decide_result_day(build_context(char, session), choice)
    return await commit_engine_result(result, char, session, bg_tasks)
