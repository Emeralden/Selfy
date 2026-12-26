"""Selfy v3.0 Deep Sub-Simulations Router (Zoo, Startup ERP, Racing Garage, Multi-Pet, Real Estate)."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, BackgroundTasks, Body, HTTPException
import selfy_engine

from SelfyAPI.dependencies import FreeOwnedCharDep, OwnedCharDep, SessionDep
from SelfyAPI.services.engine_bridge import (
    apply_outcome,
    build_context,
    is_precondition_rejection,
    is_within_rate_limit,
    record_rate_limit,
)

router = APIRouter(prefix="/v3", tags=["v3_sims"])


@router.get("/{char_id}/{sim}")
def v3_dashboard(sim: str, char: OwnedCharDep, session: SessionDep):
    try:
        return selfy_engine.get_v3_dashboard(build_context(char, session), sim)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/{char_id}/{sim}/{action}")
async def v3_action(
    sim: str,
    action: str,
    char: FreeOwnedCharDep,
    session: SessionDep,
    bg_tasks: BackgroundTasks,
    payload: dict[str, Any] = Body(default_factory=dict),
):
    rate_key = f"v3:{sim}:{action}"
    limit = selfy_engine.get_v3_action_limit(sim, action)
    if not is_within_rate_limit(char, rate_key, limit):
        raise HTTPException(
            status_code=429,
            detail="Yearly limit reached for this action — try again next year!",
        )

    outcome = selfy_engine.resolve_v3_action(build_context(char, session), sim, action, payload)
    if not outcome.error and not is_precondition_rejection(outcome):
        record_rate_limit(char, rate_key)
    return await apply_outcome(outcome, char, session, bg_tasks)
