"""Lifecycle router — Birth, sequential in-process Age-Up & unified interactive Prompt Choice."""

from __future__ import annotations

import uuid
from typing import Any, Dict, List

from fastapi import APIRouter, BackgroundTasks, HTTPException
from pydantic import BaseModel
import selfy_engine

from SelfyAPI.dependencies import LockedOwnedCharDep, SessionDep, UnblockedAliveOwnedCharDep, UserDep
from SelfyAPI.models.character import Character, CharacterCreate
from SelfyAPI.models.enums import Gender, Stage
from SelfyAPI.models.event import LifeEvent
from SelfyAPI.schemas.character import CharacterRead
from SelfyAPI.services.engine_bridge import (
    build_context,
    commit_engine_result,
    load_world_state,
    project_character_read,
    sync_char_headers,
)
from SelfyAPI.services.naming import generate_name_async, get_states as svc_get_states

router = APIRouter(prefix="/life")


class AgeUpResponse(BaseModel):
    character: CharacterRead
    scenarios: List[Dict[str, Any]] = []
    new_events: List[Dict[str, Any]] = []


class PromptChoiceBody(BaseModel):
    event_id: str
    choice_id: str
    npc_id: str | None = None


@router.get("/states")
async def get_states_route(country: str):
    states = await svc_get_states(country)
    if not states:
        raise HTTPException(status_code=404, detail=f"No states found for country: {country}")
    return states


@router.get("/generate-name")
async def generate_name_route(gender: str, country: str, state: str):
    try:
        first_name, last_name = await generate_name_async(gender, country, state)
        return {"first_name": first_name, "last_name": last_name}
    except (ValueError, KeyError) as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/birth", response_model=CharacterRead)
async def birth_character(
    char_in: CharacterCreate,
    session: SessionDep,
    user: UserDep,
):
    char_uuid = uuid.uuid4()
    try:
        ws, first_mem = selfy_engine.birth_character_state(
            char_id=str(char_uuid),
            first_name=char_in.first_name,
            last_name=char_in.last_name,
            gender=char_in.gender.value,
            country=char_in.country,
            state_name=char_in.state,
        )
    except (KeyError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=f"Invalid country or state: {exc}")

    new_char = Character(
        id=char_uuid,
        user_id=user.id,
        first_name=ws.char.first_name,
        last_name=ws.char.last_name,
        gender=Gender(ws.char.gender),
        country=ws.char.country,
        state=ws.char.state,
        age=ws.char.age,
        stage=Stage(ws.char.stage),
        alive=ws.char.alive,
        cash=ws.char.cash,
        job_title=ws.char.job_title,
        avatar_url=ws.char.avatar_url,
    )
    sync_char_headers(new_char, ws)
    first_memory = LifeEvent(char_id=new_char.id, age=0, text=first_mem)
    user.active_character_id = new_char.id

    session.add_all([new_char, first_memory, user])
    session.commit()
    return project_character_read(ws, user_id=user.id)


@router.patch("/{char_id}/age_up", response_model=AgeUpResponse)
async def age_up(
    char: UnblockedAliveOwnedCharDep,
    session: SessionDep,
    bg_tasks: BackgroundTasks,
):
    """Run one deterministic, sequential year transition via in-process selfy_engine."""
    ctx = build_context(char, session)
    result = selfy_engine.tick_age_up(ctx)
    res = await commit_engine_result(result, char, session, bg_tasks)
    return AgeUpResponse(
        character=res["character"],
        scenarios=res.get("scenarios", []),
        new_events=res.get("new_events", []),
    )


@router.post("/{char_id}/prompt-choice")
async def resolve_prompt_choice(
    body: PromptChoiceBody,
    char: LockedOwnedCharDep,
    session: SessionDep,
    bg_tasks: BackgroundTasks,
):
    """Unified choice resolver for ALL interactive YAML prompts (scripted, ambient, marriage, result day)."""
    ws = load_world_state(char, session)
    pending = ws.pending_prompt
    pending_npc_id = pending.npc_id if pending is not None else None
    if body.npc_id and body.npc_id != pending_npc_id:
        raise HTTPException(status_code=400, detail="A prompt's NPC target cannot be changed.")

    if pending_npc_id:
        try:
            uuid.UUID(str(pending_npc_id))
        except ValueError:
            raise HTTPException(status_code=409, detail="The prompt's NPC target is invalid.")
        if not any(n.id == str(pending_npc_id) for n in ws.npcs):
            raise HTTPException(status_code=409, detail="The prompt's NPC target is no longer available.")

    ctx = build_context(char, session, npc_id=pending_npc_id)
    result = selfy_engine.resolve_any_prompt(ctx, body.event_id, body.choice_id)
    return await commit_engine_result(result, char, session, bg_tasks)


class ContinueAsChildBody(BaseModel):
    child_npc_id: str
    early: bool = False


@router.post("/{char_id}/continue-as-child", response_model=CharacterRead)
async def continue_as_child(
    body: ContinueAsChildBody,
    parent: LockedOwnedCharDep,
    session: SessionDep,
    user: UserDep,
):
    """Generational Dynasty transfer: play as a living Child NPC with pure dual-WorldState conservation."""
    try:
        child_uuid = uuid.UUID(body.child_npc_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid child_npc_id.")

    parent_ws = load_world_state(parent, session)
    will_mode = str(parent_ws.flags.get("will_mode") or "split_equally")
    if not any(n.id == str(child_uuid) and n.role == "Child" and n.alive for n in parent_ws.npcs):
        raise HTTPException(status_code=404, detail="Living child NPC not found.")

    try:
        parent_updated, heir_ws, memory_text = selfy_engine.execute_dynasty_transfer(
            parent_ws, str(child_uuid), will_mode, early=body.early
        )
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))

    heir = Character(
        id=uuid.UUID(heir_ws.char.id),
        user_id=user.id,
        first_name=heir_ws.char.first_name,
        last_name=heir_ws.char.last_name,
        gender=Gender(heir_ws.char.gender),
        country=heir_ws.char.country,
        state=heir_ws.char.state,
        age=heir_ws.char.age,
        stage=Stage(heir_ws.char.stage),
        alive=heir_ws.char.alive,
        cash=heir_ws.char.cash,
        job_title=heir_ws.char.job_title,
        avatar_url=heir_ws.char.avatar_url,
    )
    sync_char_headers(parent, parent_updated)
    sync_char_headers(heir, heir_ws)
    session.info[f"ws:{parent.id}"] = parent_updated
    session.info[f"ws:{heir.id}"] = heir_ws

    first_mem = LifeEvent(char_id=heir.id, age=heir.age, text=memory_text)
    user.active_character_id = heir.id
    session.add_all([parent, heir, first_mem, user])
    session.commit()
    return project_character_read(heir_ws, user_id=user.id)
