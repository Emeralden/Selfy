"""Selfy v3.0 Deep Sub-Simulations Router (rate limits enforced inside selfy_engine)."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, BackgroundTasks, Body, HTTPException
import selfy_engine

from SelfyAPI.dependencies import OwnedCharDep, SessionDep, UnblockedAliveOwnedCharDep
from SelfyAPI.services.engine_bridge import build_context, commit_engine_result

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
    char: UnblockedAliveOwnedCharDep,
    session: SessionDep,
    bg_tasks: BackgroundTasks,
    payload: dict[str, Any] = Body(default_factory=dict),
):
    try:
        result = selfy_engine.resolve_v3_action(build_context(char, session), sim, action, payload)
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=f"Invalid payload: {exc}")
    return await commit_engine_result(result, char, session, bg_tasks)
