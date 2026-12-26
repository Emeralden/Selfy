"""Lifecycle router — Birth, sequential in-process Age-Up & unified interactive Prompt Choice."""

from __future__ import annotations

import random
import uuid
from typing import Any, Dict, List

from fastapi import APIRouter, BackgroundTasks, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm.attributes import flag_modified
from sqlmodel import select
import selfy_engine

from SelfyAPI.dependencies import AliveOwnedCharDep, OwnedCharDep, SessionDep, UserDep
from SelfyAPI.models.character import Character, CharacterCreate, Gender, Stage
from SelfyAPI.models.event import LifeEvent
from SelfyAPI.models.finances import Asset, AssetType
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
    if (new_char.state or "").strip().lower() == "delhi":
        new_char.tags = ["City_Delhi"]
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
    bg_tasks: BackgroundTasks,
):
    """Run one deterministic, sequential year transition via in-process selfy_engine."""
    ctx = build_context(char, session)
    outcome = selfy_engine.tick_age_up(ctx)
    res = await apply_outcome(outcome, char, session, bg_tasks)
    return AgeUpResponse(
        character=res["character"],
        scenarios=res.get("scenarios", []),
        new_events=res.get("new_events", []),
    )


@router.post("/{char_id}/prompt-choice")
async def resolve_prompt_choice(
    body: PromptChoiceBody,
    char: AliveOwnedCharDep,
    session: SessionDep,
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
    return await apply_outcome(outcome, char, session, bg_tasks, npc=target_npc)


class ContinueAsChildBody(BaseModel):
    child_npc_id: str
    early: bool = False


def _stage_for_heir_age(age: int) -> Stage:
    if age <= 0:
        return Stage.BABY
    if age <= 2:
        return Stage.TODDLER
    if age <= 5:
        return Stage.PRE_SCHOOL
    if age <= 15:
        return Stage.SCHOOL
    if age <= 17:
        return Stage.INTERMEDIATE
    if age <= 60:
        return Stage.ADULT
    return Stage.ELDER


@router.post("/{char_id}/continue-as-child", response_model=Character)
async def continue_as_child(
    body: ContinueAsChildBody,
    parent: OwnedCharDep,
    session: SessionDep,
    user: UserDep,
    bg_tasks: BackgroundTasks,
):
    """Generational Dynasty transfer: play as a living Child NPC with estate & legacy momentum."""
    if parent.alive and not body.early:
        raise HTTPException(status_code=400, detail="You can only continue as your child after passing away.")
    if (parent.game_state or {}).get("flags", {}).get("dynasty_continued"):
        raise HTTPException(status_code=400, detail="You have already continued this dynasty as an heir.")

    try:
        child_uuid = uuid.UUID(body.child_npc_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid child_npc_id.")

    all_npcs = session.exec(select(NPC).where(NPC.char_id == parent.id)).all()
    living_children = [n for n in all_npcs if n.role == NPCRole.CHILD and n.alive]
    child = next((n for n in living_children if n.id == child_uuid), None)
    if not child:
        raise HTTPException(status_code=404, detail="Living child NPC not found.")

    parent_ctx = build_context(parent, session)
    net_worth = max(0, parent_ctx.net_worth)
    nepo_eligible = selfy_engine.is_nepo_legacy_eligible(parent_ctx)

    # Apply Will & Testament mode (split_equally | favorite_child | donate_charity)
    will_mode = str((parent.game_state or {}).get("flags", {}).get("will_mode") or "split_equally")
    parent_assets = session.exec(select(Asset).where(Asset.character_id == parent.id)).all()
    all_houses = [a for a in parent_assets if a.type == AssetType.HOUSE]
    re_value = sum(a.current_value for a in all_houses)
    liquid_pool = max(0, net_worth - re_value)

    favorite_id = max(living_children, key=lambda c: c.affection).id if living_children else child.id
    if will_mode == "donate_charity":
        inherited_real_estate = []
        liquid_share = 0
        will_note = " Per parent's Will, 100% of the estate went to charity!"
    elif will_mode == "favorite_child":
        if child.id == favorite_id:
            inherited_real_estate = all_houses
            liquid_share = liquid_pool
            will_note = " Per parent's Will, you inherited 100% as the favorite child!"
        else:
            inherited_real_estate = []
            liquid_share = 0
            will_note = " Per parent's Will, everything went to your favorite sibling!"
    else:
        inherited_real_estate = all_houses
        liquid_share = liquid_pool // max(1, len(living_children))
        will_note = ""

    parent_gen = int((parent.game_state or {}).get("generation", 1))
    next_gen = parent_gen + 1
    parent_name = f"{parent.first_name} {parent.last_name}".strip()

    heir_tags: list[str] = []
    appeal = 75
    savvy = 25
    if nepo_eligible:
        heir_tags.append("Nepo_Legacy")
        appeal = min(100, appeal + 10)
        savvy = min(100, savvy + 10)

    heir = Character(
        user_id=user.id,
        first_name=child.first_name,
        last_name=child.last_name,
        gender=child.gender,
        country=parent.country,
        state=parent.state,
        age=child.age,
        stage=_stage_for_heir_age(child.age),
        alive=True,
        cash=liquid_share,
        appeal=appeal,
        savvy=savvy,
        avatar_url=child.avatar_url,
        tags=heir_tags,
        game_state={
            "generation": next_gen,
            "flags": {"inherited_from": parent_name},
        },
    )
    session.add(heir)
    session.flush()

    # Transfer Real Estate deeds to the primary heir
    for prop in inherited_real_estate:
        session.add(Asset(
            character_id=heir.id,
            type=prop.type,
            name=prop.name,
            current_value=prop.current_value,
        ))

    # Bloodline continuity: deceased player becomes dead Parent; surviving Spouse becomes living Parent
    parent_role = NPCRole.FATHER if parent.gender == Gender.MALE else NPCRole.MOTHER
    session.add(NPC(
        char_id=heir.id,
        first_name=parent.first_name,
        last_name=parent.last_name,
        age=parent.age,
        gender=parent.gender,
        role=parent_role,
        alive=parent.alive,
        is_significant=True,
        affection=child.affection,
        trust=child.trust,
        respect=child.respect,
        avatar_url=parent.avatar_url,
    ))

    spouse = next((n for n in all_npcs if n.role == NPCRole.SPOUSE and n.alive), None)
    if spouse:
        spouse_role = NPCRole.MOTHER if parent_role == NPCRole.FATHER else NPCRole.FATHER
        session.add(NPC(
            char_id=heir.id,
            first_name=spouse.first_name,
            last_name=spouse.last_name,
            age=spouse.age,
            gender=spouse.gender,
            role=spouse_role,
            alive=True,
            is_significant=True,
            affection=spouse.affection,
            trust=spouse.trust,
            respect=spouse.respect,
            avatar_url=spouse.avatar_url,
        ))

    # Other living children become Sibling NPCs
    for sib in living_children:
        if sib.id == child.id:
            continue
        sib_resentment = min(
            100,
            (sib.resentment or 50) + (40 if (will_mode == "favorite_child" and child.id == favorite_id) else 0),
        )
        session.add(NPC(
            char_id=heir.id,
            first_name=sib.first_name,
            last_name=sib.last_name,
            age=sib.age,
            gender=sib.gender,
            role=NPCRole.SIBLING,
            alive=True,
            is_significant=True,
            affection=sib.affection,
            trust=sib.trust,
            respect=sib.respect,
            resentment=sib_resentment,
            avatar_url=sib.avatar_url,
        ))

    nepo_note = " You carry the Legacy head-start." if nepo_eligible else ""
    prop_note = f" Plus {len(inherited_real_estate)} inherited property deed(s)." if inherited_real_estate else ""
    lead = f"{parent_name} passed the torch early!" if body.early else f"Stepped into {parent_name}'s shoes"
    first_mem = LifeEvent(
        char_id=heir.id,
        age=heir.age,
        text=f"Gen {next_gen} begins! {lead} with ₹{liquid_share:,}.{prop_note}{will_note}{nepo_note}",
    )
    parent_gs = dict(parent.game_state or {})
    parent_flags = dict(parent_gs.get("flags") or {})
    parent_flags["dynasty_continued"] = True
    parent_gs["flags"] = parent_flags
    parent.game_state = parent_gs
    flag_modified(parent, "game_state")

    user.active_character_id = heir.id
    session.add_all([parent, first_mem, user])
    session.commit()
    session.refresh(heir)
    bg_tasks.add_task(embed_and_save, first_mem.id)
    return heir
