"""NPC interaction router — authenticated GET /actions + POST /interact via selfy_engine."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, BackgroundTasks, HTTPException
from pydantic import BaseModel
import selfy_engine

from SelfyAPI.dependencies import AliveOwnedCharDep, OwnedCharDep, RedisDep, SessionDep
from SelfyAPI.models.npc import NPC
from SelfyAPI.services.engine_bridge import (
    apply_outcome,
    build_context,
    check_and_record_rate_limit,
)

router = APIRouter(prefix="/npc")


class NpcInteractBody(BaseModel):
    action_name: str
    outcome: str | None = None


def _get_npc_or_404(session, char_id: uuid.UUID, npc_id: uuid.UUID) -> NPC:
    npc = session.get(NPC, npc_id)
    if not npc or npc.char_id != char_id:
        raise HTTPException(status_code=404, detail="NPC not found.")
    return npc


@router.get("/{char_id}/{npc_id}/actions")
async def get_actions(npc_id: uuid.UUID, char: OwnedCharDep, session: SessionDep):
    npc = _get_npc_or_404(session, char.id, npc_id)
    if not npc.alive:
        return []
    return selfy_engine.list_npc_actions(build_context(char, session, npc=npc))


@router.post("/{char_id}/{npc_id}/interact")
async def interact(
    npc_id: uuid.UUID,
    body: NpcInteractBody,
    char: AliveOwnedCharDep,
    session: SessionDep,
    redis: RedisDep,
    bg_tasks: BackgroundTasks,
):
    npc = _get_npc_or_404(session, char.id, npc_id)
    if not npc.alive:
        raise HTTPException(status_code=400, detail="This person has passed away.")

    ctx = build_context(char, session, npc=npc)
    available = selfy_engine.list_npc_actions(ctx)
    meta = next((a for a in available if a["id"] == body.action_name), None)
    if not meta:
        raise HTTPException(
            status_code=403,
            detail=f"Action '{body.action_name}' not available for NPC role '{npc.role.value}'.",
        )

    stats_apply = check_and_record_rate_limit(
        char, f"npc:{npc.id}:{body.action_name}", int(meta.get("yearly_limit", 99))
    )
    outcome = selfy_engine.resolve_npc_action(
        body.action_name,
        ctx,
        outcome_choice=body.outcome,
        apply_effects=stats_apply,
    )
    return await apply_outcome(outcome, char, session, redis, bg_tasks, npc=npc if stats_apply else None)
