"""Character management, timeline, NPC listings & Social Hub actions."""

from __future__ import annotations

import uuid
from typing import List

from fastapi import APIRouter, BackgroundTasks, HTTPException
from pydantic import BaseModel
from sqlmodel import col, select
import selfy_engine

from SelfyAPI.dependencies import FreeOwnedCharDep, OwnedCharDep, SessionDep, UserDep
from SelfyAPI.models.character import Character
from SelfyAPI.models.event import LifeEvent
from SelfyAPI.models.npc import NPC
from SelfyAPI.schemas.character import CharacterRead
from SelfyAPI.schemas.event import LifeEventRead
from SelfyAPI.routers.actions import execute_rate_limited_action
from SelfyAPI.services.engine_bridge import build_context
from SelfyAPI.services.social import (
    assign_batch_avatars,
    collect_cohort_exclusions,
    record_used_identities,
)
from .finance import get_net_worth

router = APIRouter(prefix="/character")


class AvatarUpdate(BaseModel):
    avatar_url: str


@router.patch("/{char_id}/avatar")
async def update_avatar(body: AvatarUpdate, char: OwnedCharDep, session: SessionDep):
    char.avatar_url = body.avatar_url
    session.add(char)
    session.commit()
    return {"message": "Avatar updated successfully", "avatar_url": char.avatar_url}


# ── Static routes MUST precede /{char_id} ─────────────────────────────────────

@router.post("/shelve")
async def shelve_character(session: SessionDep, user: UserDep):
    if not user.active_character_id:
        raise HTTPException(status_code=400, detail="No active character to shelve.")
    user.active_character_id = None
    session.add(user)
    session.commit()
    return {"message": "Character shelved. Start a new life!"}


@router.get("/saved", response_model=List[Character])
def get_saved_characters(session: SessionDep, user: UserDep):
    query = select(Character).where(
        Character.user_id == user.id,
        Character.alive == True,
        Character.id != user.active_character_id,
    )
    return session.exec(query).all()


@router.get("/cemetery", response_model=List[Character])
def get_cemetery_characters(session: SessionDep, user: UserDep):
    query = select(Character).where(
        Character.user_id == user.id,
        Character.alive == False,
    )
    return session.exec(query).all()


@router.post("/{char_id}/resume")
async def resume_character(char: OwnedCharDep, session: SessionDep, user: UserDep):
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
async def delete_character(char: OwnedCharDep, session: SessionDep, user: UserDep):
    if user.active_character_id and str(user.active_character_id) == str(char.id):
        raise HTTPException(status_code=400, detail="Cannot delete your active character. Shelve it first.")
    session.delete(char)
    session.commit()
    return {"message": f"{char.first_name} {char.last_name}'s life has been erased."}


# ── Character reads (ownership-enforced) ──────────────────────────────────────

@router.get("/{char_id}", response_model=CharacterRead)
def get_char(char: OwnedCharDep):
    _ = (char.investments, char.assets, char.debts)
    return char


@router.get("/{char_id}/net-worth")
def get_character_net_worth(char: OwnedCharDep):
    return {"net_worth": get_net_worth(char)}


@router.get("/{char_id}/tombstone")
def get_character_tombstone(char: OwnedCharDep, session: SessionDep):
    gs = char.game_state or {}
    badge = (gs.get("flags") or {}).get("tombstone_badge")
    if not badge:
        badge = selfy_engine.evaluate_tombstone_badge(build_context(char, session))
    return {
        "generation": int(gs.get("generation", 1)),
        "badge": badge,
        "net_worth": get_net_worth(char),
    }


@router.get("/{char_id}/events", response_model=List[LifeEventRead])
def get_events(char: OwnedCharDep, session: SessionDep):
    query = (
        select(LifeEvent)
        .where(LifeEvent.char_id == char.id)
        .order_by(col(LifeEvent.age))
    )
    return session.exec(query).all()


@router.get("/{char_id}/npcs", response_model=List[NPC])
def get_npcs(char: OwnedCharDep, session: SessionDep):
    query = (
        select(NPC)
        .where(NPC.char_id == char.id)
        .order_by(col(NPC.first_name), col(NPC.last_name), col(NPC.id))
    )
    return session.exec(query).all()


@router.get("/{char_id}/npcs/{npc_id}", response_model=NPC)
def get_npc(npc_id: uuid.UUID, char: OwnedCharDep, session: SessionDep):
    npc = session.exec(select(NPC).where(NPC.char_id == char.id, NPC.id == npc_id)).first()
    if not npc:
        raise HTTPException(status_code=404, detail="NPC not found.")
    return npc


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
    char: FreeOwnedCharDep,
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
    char: FreeOwnedCharDep,
    session: SessionDep,
    bg_tasks: BackgroundTasks,
):
    return await _run_social_hub_action(
        "arranged_rishta",
        "Your family already set up a rishta this year!",
        char, session, bg_tasks,
    )
