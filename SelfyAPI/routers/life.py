"""Lifecycle router — Birth, sequential in-process Age-Up & unified interactive Prompt Choice."""

from __future__ import annotations

import random
import uuid
from typing import Any, Dict, List

from fastapi import APIRouter, BackgroundTasks, HTTPException
from pydantic import BaseModel
import selfy_engine

from SelfyAPI.dependencies import AliveOwnedCharDep, RedisDep, SessionDep, UserDep
from SelfyAPI.models.character import Character, CharacterCreate, Gender
from SelfyAPI.models.event import LifeEvent
from SelfyAPI.models.npc import NPC, NPCRole
from SelfyAPI.schemas.character import CharacterRead
from SelfyAPI.services.director import embed_and_save
from SelfyAPI.services.engine_bridge import apply_outcome, build_context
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


@router.post("/birth", response_model=Character)
async def birth_character(
    char_in: CharacterCreate,
    session: SessionDep,
    user: UserDep,
    bg_tasks: BackgroundTasks,
):
    spawn_cfg = selfy_engine.get_raw_rules("npc_spawn.yaml").get("parent", {"min_age": 20, "max_age": 35})
    p_lo, p_hi = int(spawn_cfg.get("min_age", 20)), int(spawn_cfg.get("max_age", 35))

    new_char = Character(**char_in.model_dump())
    new_char.user_id = user.id
    family_name = new_char.last_name

    dad_first, _ = selfy_engine.generate_name("Male", new_char.country, new_char.state)
    mom_first, _ = selfy_engine.generate_name("Female", new_char.country, new_char.state)

    dad = NPC(
        first_name=dad_first, last_name=family_name,
        age=random.randint(p_lo, p_hi), gender=Gender.MALE,
        role=NPCRole.FATHER, char_id=new_char.id, is_significant=True,
    )
    mom = NPC(
        first_name=mom_first, last_name=family_name,
        age=random.randint(p_lo, p_hi), gender=Gender.FEMALE,
        role=NPCRole.MOTHER, char_id=new_char.id, is_significant=True,
    )

    session.add(new_char)
    session.commit()
    session.refresh(new_char)

    # Generate family avatars in-process with matched skin tone
    char_av = selfy_engine.generate_avatar({
        "first_name": new_char.first_name, "id": str(new_char.id),
        "age": new_char.age, "gender": new_char.gender.value, "state": new_char.state,
    })
    new_char.avatar_url = char_av.get("avatar_url")
    skin = char_av.get("skin_color")

    dad.avatar_url = selfy_engine.generate_avatar({
        "first_name": dad.first_name, "id": str(dad.id),
        "age": dad.age, "gender": "Male", "state": new_char.state, "skin_color": skin,
    }).get("avatar_url")
    mom.avatar_url = selfy_engine.generate_avatar({
        "first_name": mom.first_name, "id": str(mom.id),
        "age": mom.age, "gender": "Female", "state": new_char.state, "skin_color": skin,
    }).get("avatar_url")

    first_memory = LifeEvent(
        char_id=new_char.id,
        age=0,
        text=f"I was born as a {new_char.gender.value}. My name is {new_char.first_name} {new_char.last_name}.",
    )
    user.active_character_id = new_char.id

    session.add_all([new_char, dad, mom, first_memory, user])
    session.commit()
    session.refresh(new_char)
    bg_tasks.add_task(embed_and_save, first_memory.id)
    return new_char


@router.patch("/{char_id}/age_up", response_model=AgeUpResponse)
async def age_up(
    char: AliveOwnedCharDep,
    session: SessionDep,
    redis: RedisDep,
    bg_tasks: BackgroundTasks,
):
    """Run one deterministic, sequential year transition via in-process selfy_engine."""
    ctx = build_context(char, session)
    outcome = selfy_engine.tick_age_up(ctx)
    res = await apply_outcome(outcome, char, session, redis, bg_tasks)
    _ = (char.investments, char.assets, char.debts)
    return AgeUpResponse(
        character=char,
        scenarios=res.get("scenarios", []),
        new_events=res.get("new_events", []),
    )


@router.post("/{char_id}/prompt-choice")
async def resolve_prompt_choice(
    body: PromptChoiceBody,
    char: AliveOwnedCharDep,
    session: SessionDep,
    redis: RedisDep,
    bg_tasks: BackgroundTasks,
):
    """Unified choice resolver for ALL interactive YAML prompts (scripted, ambient, marriage, result day)."""
    pending = (char.game_state or {}).get("pending_prompt") or {}
    npc_id_str = body.npc_id or pending.get("npc_id")
    target_npc = None
    if npc_id_str:
        try:
            cand = session.get(NPC, uuid.UUID(str(npc_id_str)))
            if cand and cand.char_id == char.id:
                target_npc = cand
        except ValueError:
            target_npc = None

    ctx = build_context(char, session, npc=target_npc)
    outcome = selfy_engine.resolve_any_prompt(ctx, body.event_id, body.choice_id)
    return await apply_outcome(outcome, char, session, redis, bg_tasks, npc=target_npc)
