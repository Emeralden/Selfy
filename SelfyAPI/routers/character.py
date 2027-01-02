"""Character management, timeline, NPC listings & Social Hub actions (v3 WorldState)."""

from __future__ import annotations

import uuid
from typing import List

from fastapi import APIRouter, BackgroundTasks, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import defer
from sqlmodel import col, delete, select
import selfy_engine

from SelfyAPI.dependencies import (
    AliveOwnedCharDep,
    LockedOwnedCharDep,
    OwnedCharDep,
    SessionDep,
    UnblockedFreeOwnedCharDep,
    UserDep,
)
from SelfyAPI.models.character import Character
from SelfyAPI.models.enums import Gender, NPCRole
from SelfyAPI.models.event import LifeEvent
from SelfyAPI.routers.actions import execute_rate_limited_action
from SelfyAPI.schemas.character import CharacterRead, CharacterSummary
from SelfyAPI.schemas.event import LifeEventRead
from SelfyAPI.schemas.npc import NpcRead
from SelfyAPI.services.engine_bridge import (
    build_context,
    commit_engine_result,
    load_world_state,
    project_character_read,
    project_character_summary,
)

router = APIRouter(prefix="/character")


def _npc_to_read(n, char_id: str) -> NpcRead:
    return NpcRead(
        id=n.id,
        char_id=char_id,
        first_name=n.first_name,
        last_name=n.last_name,
        age=n.age,
        gender=Gender(n.gender),
        role=NPCRole(n.role),
        alive=n.alive,
        temperament=n.temperament,
        resentment=n.resentment,
        affection=n.affection,
        trust=n.trust,
        respect=n.respect,
        is_significant=n.is_significant,
        tags=list(n.tags),
        avatar_url=n.avatar_url,
    )


class AvatarUpdate(BaseModel):
    avatar_url: str


@router.patch("/{char_id}/avatar")
async def update_avatar(
    body: AvatarUpdate,
    char: AliveOwnedCharDep,
    session: SessionDep,
    bg_tasks: BackgroundTasks,
):
    ctx = build_context(char, session)
    result = selfy_engine.set_avatar(ctx, body.avatar_url)
    committed = await commit_engine_result(result, char, session, bg_tasks)
    return {
        "message": "Avatar updated successfully",
        "avatar_url": committed["character"]["avatar_url"],
    }


# ── Static routes MUST precede /{char_id} ─────────────────────────────────────

@router.post("/shelve")
async def shelve_character(session: SessionDep, user: UserDep):
    if not user.active_character_id:
        raise HTTPException(status_code=400, detail="No active character to shelve.")
    user.active_character_id = None
    session.add(user)
    session.commit()
    return {"message": "Character shelved. Start a new life!"}


@router.get("/saved", response_model=List[CharacterSummary])
def get_saved_characters(session: SessionDep, user: UserDep):
    query = (
        select(Character)
        .options(defer(Character.world_state))
        .where(
            Character.user_id == user.id,
            Character.alive == True,
            Character.id != user.active_character_id,
        )
    )
    return [project_character_summary(c) for c in session.exec(query).all()]


@router.get("/cemetery", response_model=List[CharacterSummary])
def get_cemetery_characters(session: SessionDep, user: UserDep):
    query = (
        select(Character)
        .options(defer(Character.world_state))
        .where(
            Character.user_id == user.id,
            Character.alive == False,
        )
    )
    return [project_character_summary(c) for c in session.exec(query).all()]


@router.post("/{char_id}/resume")
async def resume_character(char: LockedOwnedCharDep, session: SessionDep, user: UserDep):
    if not char.alive:
        raise HTTPException(status_code=400, detail="Cannot resume a dead character.")
    if str(char.id) == str(user.active_character_id):
        raise HTTPException(status_code=400, detail="This character is already active.")

    previous_id = user.active_character_id
    user.active_character_id = char.id
    session.add(user)
    session.commit()

    saved_name = None
    if previous_id:
        prev = session.get(Character, previous_id)
        if prev:
            saved_name = f"{prev.first_name} {prev.last_name}"

    return {
        "message": f"Resumed {char.first_name} {char.last_name}!",
        "saved_previous": saved_name,
    }


@router.delete("/{char_id}/delete")
async def delete_character(char: LockedOwnedCharDep, session: SessionDep, user: UserDep):
    if user.active_character_id and str(user.active_character_id) == str(char.id):
        raise HTTPException(status_code=400, detail="Cannot delete your active character. Shelve it first.")
    session.exec(delete(LifeEvent).where(LifeEvent.char_id == char.id))
    name = f"{char.first_name} {char.last_name}"
    session.delete(char)
    session.commit()
    return {"message": f"{name}'s life has been erased."}


# ── Character reads (ownership-enforced) ──────────────────────────────────────

@router.get("/{char_id}", response_model=CharacterRead)
def get_char(char: OwnedCharDep, session: SessionDep):
    ws = load_world_state(char, session)
    return project_character_read(ws, user_id=char.user_id)


@router.get("/{char_id}/net-worth")
def get_character_net_worth(char: OwnedCharDep, session: SessionDep):
    return {"net_worth": build_context(char, session).net_worth}


@router.get("/{char_id}/tombstone")
def get_character_tombstone(char: OwnedCharDep, session: SessionDep):
    ws = load_world_state(char, session)
    ctx = build_context(char, session)
    badge = ws.flags.get("tombstone_badge")
    if not badge:
        badge = selfy_engine.evaluate_tombstone_badge(ctx)
    return {
        "generation": ws.generation,
        "badge": badge,
        "net_worth": ctx.net_worth,
    }


@router.get("/{char_id}/events", response_model=List[LifeEventRead])
def get_events(char: OwnedCharDep, session: SessionDep):
    query = (
        select(LifeEvent)
        .where(LifeEvent.char_id == char.id)
        .order_by(col(LifeEvent.age))
    )
    return session.exec(query).all()


@router.get("/{char_id}/npcs", response_model=List[NpcRead])
def get_npcs(char: OwnedCharDep, session: SessionDep):
    ws = load_world_state(char, session)
    cid = str(char.id)
    ordered = sorted(ws.npcs, key=lambda n: (n.first_name, n.last_name, n.id))
    return [_npc_to_read(n, cid) for n in ordered]


@router.get("/{char_id}/npcs/{npc_id}", response_model=NpcRead)
def get_npc(npc_id: uuid.UUID, char: OwnedCharDep, session: SessionDep):
    ws = load_world_state(char, session)
    target = next((n for n in ws.npcs if n.id == str(npc_id)), None)
    if target is None:
        raise HTTPException(status_code=404, detail="NPC not found.")
    return _npc_to_read(target, str(char.id))


# ── Social Hub Actions (100% YAML via actions_social_hub.yaml) ────────────────

async def _run_social_hub_action(
    action_id: str,
    rate_msg: str,
    char: Character,
    session,
    bg_tasks: BackgroundTasks,
):
    return await execute_rate_limited_action(
        "social_hub",
        action_id,
        char,
        session,
        bg_tasks,
        not_available_status=400,
        not_available_detail="Action not available right now.",
        rate_msg=rate_msg,
    )


@router.post("/{char_id}/npcs/meet")
async def meet_someone_new(
    char: UnblockedFreeOwnedCharDep,
    session: SessionDep,
    bg_tasks: BackgroundTasks,
):
    return await _run_social_hub_action(
        "meet_partner",
        "You've already met enough new people this year. Try next year!",
        char, session, bg_tasks,
    )


@router.post("/{char_id}/npcs/rishta")
async def arranged_rishta(
    char: UnblockedFreeOwnedCharDep,
    session: SessionDep,
    bg_tasks: BackgroundTasks,
):
    return await _run_social_hub_action(
        "arranged_rishta",
        "Your family already set up a rishta this year!",
        char, session, bg_tasks,
    )
