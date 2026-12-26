"""Generic action router factory — stamps out GET /actions + POST /action for any phase."""

from __future__ import annotations

from fastapi import APIRouter, BackgroundTasks, HTTPException
from pydantic import BaseModel
import selfy_engine

from SelfyAPI.dependencies import AliveOwnedCharDep, OwnedCharDep, SessionDep
from SelfyAPI.services.engine_bridge import (
    apply_outcome,
    build_context,
    is_precondition_rejection,
    is_within_rate_limit,
    record_rate_limit,
)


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
    """Shared action execution: availability check -> pre-check rate limit -> resolve -> post-record on real effect."""
    ctx = build_context(char, session)
    available = selfy_engine.list_phase_actions(phase, ctx)
    meta = next((a for a in available if a["id"] == action_id), None)
    if not meta:
        raise HTTPException(status_code=not_available_status, detail=not_available_detail)

    rate_key = f"{phase}:{action_id}"
    limit = int(meta.get("yearly_limit", 99))
    if not is_within_rate_limit(char, rate_key, limit):
        raise HTTPException(status_code=429, detail=rate_msg)

    outcome = selfy_engine.resolve_phase_action(
        phase,
        action_id,
        ctx,
        outcome_choice=outcome_choice,
        apply_effects=True,
    )
    if not outcome.error and not is_precondition_rejection(outcome):
        record_rate_limit(char, rate_key)
    return await apply_outcome(outcome, char, session, bg_tasks)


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
