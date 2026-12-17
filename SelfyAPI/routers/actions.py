"""Generic action router factory — stamps out GET /actions + POST /action for any phase."""

from __future__ import annotations

from fastapi import APIRouter, BackgroundTasks, HTTPException
from pydantic import BaseModel
import selfy_engine

from SelfyAPI.dependencies import AliveOwnedCharDep, OwnedCharDep, RedisDep, SessionDep
from SelfyAPI.services.engine_bridge import (
    apply_outcome,
    build_context,
    check_and_record_rate_limit,
)


class ActionExecuteBody(BaseModel):
    action_name: str
    outcome: str | None = None


def make_action_router(prefix: str, phase: str) -> APIRouter:
    """Create a router with authenticated GET /{prefix}/{char_id}/actions & POST /{prefix}/{char_id}/action."""
    router = APIRouter(prefix=f"/{prefix}")

    @router.get("/{char_id}/actions")
    async def get_actions(char: OwnedCharDep, session: SessionDep):
        ctx = build_context(char, session)
        return selfy_engine.list_phase_actions(phase, ctx)

    @router.post("/{char_id}/action")
    async def do_action(
        body: ActionExecuteBody,
        char: AliveOwnedCharDep,
        session: SessionDep,
        redis: RedisDep,
        bg_tasks: BackgroundTasks,
    ):
        ctx = build_context(char, session)
        available = selfy_engine.list_phase_actions(phase, ctx)
        meta = next((a for a in available if a["id"] == body.action_name), None)
        if not meta:
            raise HTTPException(status_code=403, detail="Action not available.")

        stats_apply = check_and_record_rate_limit(
            char, f"{phase}:{body.action_name}", int(meta.get("yearly_limit", 99))
        )
        outcome = selfy_engine.resolve_phase_action(
            phase,
            body.action_name,
            ctx,
            outcome_choice=body.outcome,
            apply_effects=stats_apply,
        )
        return await apply_outcome(outcome, char, session, redis, bg_tasks)

    return router
