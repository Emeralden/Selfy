"""Generic action router factory — stamps out GET /actions + POST /action for any phase."""

from __future__ import annotations

from fastapi import APIRouter, BackgroundTasks, HTTPException
from pydantic import BaseModel
import selfy_engine

from SelfyAPI.dependencies import AliveOwnedCharDep, OwnedCharDep, SessionDep, has_blocking_prompt
from SelfyAPI.services.engine_bridge import build_context, commit_engine_result


class ActionExecuteBody(BaseModel):
    action_name: str
    outcome: str | None = None


async def execute_rate_limited_action(
    phase: str,
    action_id: str,
    char,
    session,
    bg_tasks: BackgroundTasks,
    *,
    outcome_choice: str | None = None,
    not_available_status: int = 403,
    not_available_detail: str = "Action not available.",
    rate_msg: str = "Yearly limit reached for this action — try again next year!",
):
    """Shared action execution: prompt guard -> engine availability/rate checks -> atomic commit."""
    if has_blocking_prompt(char, session):
        raise HTTPException(status_code=409, detail="Resolve your active decision first!")

    ctx = build_context(char, session)
    result = selfy_engine.resolve_phase_action(
        phase,
        action_id,
        ctx,
        outcome_choice=outcome_choice,
        apply_effects=True,
        rate_limit_message=rate_msg,
    )
    if result.error and result.error_status in (403, 404):
        raise HTTPException(
            status_code=result.error_status if result.error_status == 403 else not_available_status,
            detail=result.error or not_available_detail,
        )
    return await commit_engine_result(result, char, session, bg_tasks)


def make_action_router(prefix: str, phase: str) -> APIRouter:
    """Create a router with authenticated GET /{prefix}/{char_id}/actions & POST /{prefix}/{char_id}/action."""
    router = APIRouter(prefix=f"/{prefix}")

    @router.get("/{char_id}/actions")
    def get_actions(char: OwnedCharDep, session: SessionDep):
        ctx = build_context(char, session)
        return selfy_engine.list_phase_actions(phase, ctx)

    @router.post("/{char_id}/action")
    async def do_action(
        body: ActionExecuteBody,
        char: AliveOwnedCharDep,
        session: SessionDep,
        bg_tasks: BackgroundTasks,
    ):
        return await execute_rate_limited_action(
            phase,
            body.action_name,
            char,
            session,
            bg_tasks,
            outcome_choice=body.outcome,
        )

    return router
