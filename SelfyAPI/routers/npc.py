"""NPC interaction router — authenticated GET /actions + POST /interact via selfy_engine."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, BackgroundTasks, HTTPException
from pydantic import BaseModel
import selfy_engine

from SelfyAPI.dependencies import OwnedCharDep, SessionDep, UnblockedAliveOwnedCharDep
from SelfyAPI.services.engine_bridge import build_context, commit_engine_result, load_world_state

router = APIRouter(prefix="/npc")


class NpcInteractBody(BaseModel):
    action_name: str
    outcome: str | None = None


def _get_npc_or_404(char, session, npc_id: uuid.UUID):
    ws = load_world_state(char, session)
    npc = next((n for n in ws.npcs if n.id == str(npc_id)), None)
    if npc is None:
        raise HTTPException(status_code=404, detail="NPC not found.")
    return npc


@router.get("/{char_id}/{npc_id}/actions")
def get_actions(npc_id: uuid.UUID, char: OwnedCharDep, session: SessionDep):
    npc = _get_npc_or_404(char, session, npc_id)
    if not npc.alive:
        return []
    return selfy_engine.list_npc_actions(build_context(char, session, npc_id=npc.id))


@router.post("/{char_id}/{npc_id}/interact")
async def interact(
    npc_id: uuid.UUID,
    body: NpcInteractBody,
    char: UnblockedAliveOwnedCharDep,
    session: SessionDep,
    bg_tasks: BackgroundTasks,
):
    npc = _get_npc_or_404(char, session, npc_id)
    if not npc.alive:
        raise HTTPException(status_code=400, detail="This person has passed away.")

    ctx = build_context(char, session, npc_id=npc.id)
    result = selfy_engine.resolve_npc_action(
        body.action_name,
        ctx,
        outcome_choice=body.outcome,
        apply_effects=True,
        rate_limit_message="Yearly limit reached for this interaction — try again next year!",
    )
    if result.error and result.error_status in (403, 404):
        raise HTTPException(
            status_code=result.error_status,
            detail=result.error or f"Action '{body.action_name}' not available for NPC role '{npc.role}'.",
        )
    return await commit_engine_result(result, char, session, bg_tasks)
