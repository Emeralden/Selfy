"""Thin single bridge between SelfyAPI (Postgres/LLM) and pure selfy_engine v3 WorldState."""

from __future__ import annotations

import hashlib
import logging
from typing import Any
import uuid

from fastapi import BackgroundTasks, HTTPException
from sqlalchemy.orm.attributes import flag_modified
from sqlmodel import select
import selfy_engine
from selfy_engine import EngineResult, RuntimeContext, WorldState
from selfy_engine.domain.valuations import investment_liquidation_value, liquidation_value

from SelfyAPI.models.character import Character
from SelfyAPI.models.enums import AssetType, DebtType, Gender, InvestmentType, MaritalStatus, Stage
from SelfyAPI.models.event import LifeEvent
from SelfyAPI.models.user import User
from SelfyAPI.schemas.character import (
    AssetRead,
    CharacterRead,
    CharacterSummary,
    DebtRead,
    EnterpriseRead,
    InvestmentRead,
    PetRead,
)
from SelfyAPI.services.director import generate_eulogy_from_context, select_milestone_memories
from SelfyAPI.services.llm import generate_flavor, resolve_flavor

logger = logging.getLogger(__name__)

_INTERNAL_GAME_STATE_KEYS: frozenset[str] = frozenset({
    "used_names", "used_avatars", "seen_events", "pending_prompt_queue",
})


def load_world_state(char: Character, session) -> WorldState:
    """Load & validate authoritative WorldState once per request session."""
    key = f"ws:{char.id}"
    cached = session.info.get(key)
    if cached is not None:
        return cached
    if char.world_state is None:
        raise RuntimeError(
            f"Character {char.id} has world_state=NULL. "
            "Ensure v1->v2 migration completed before serving requests."
        )
    ws = selfy_engine.upgrade_world_state(char.world_state)
    session.info[key] = ws
    return ws


def invalidate_world_state_cache(char_id: Any, session) -> None:
    session.info.pop(f"ws:{char_id}", None)


def sync_char_headers(char: Character, ws: WorldState) -> None:
    """Project the 13 indexed Character header columns + JSONB column from WorldState."""
    c = ws.char
    char.first_name = c.first_name
    char.last_name = c.last_name
    char.gender = Gender(c.gender)
    char.country = c.country
    char.state = c.state
    char.age = int(c.age)
    char.stage = Stage(c.stage)
    char.alive = bool(c.alive)
    char.cash = int(c.cash)
    char.job_title = c.job_title
    char.avatar_url = c.avatar_url
    char.world_state = ws.model_dump(mode="json")
    flag_modified(char, "world_state")


def sanitize_game_state_for_client(ws_or_gs: WorldState | dict[str, Any] | None) -> dict[str, Any]:
    """Strip server-internal bookkeeping (used_names, used_avatars, seen_events, pity:*) for clients."""
    if ws_or_gs is None:
        return {}
    if isinstance(ws_or_gs, WorldState):
        raw = {
            "schema_version": ws_or_gs.schema_version,
            "generation": ws_or_gs.generation,
            "dynasty_parent_id": ws_or_gs.dynasty_parent_id,
            "active_club": ws_or_gs.active_club,
            "counters": dict(ws_or_gs.counters),
            "yearly_counters": dict(ws_or_gs.yearly_counters),
            "yearly_counts": dict(ws_or_gs.yearly_counts),
            "scheduled": list(ws_or_gs.scheduled),
            "pending_prompt": ws_or_gs.pending_prompt.model_dump() if ws_or_gs.pending_prompt else None,
            "flags": dict(ws_or_gs.flags),
        }
    else:
        raw = dict(ws_or_gs)
    out = {k: v for k, v in raw.items() if k not in _INTERNAL_GAME_STATE_KEYS}
    if isinstance(out.get("counters"), dict):
        out["counters"] = {
            k: v for k, v in out["counters"].items()
            if not str(k).startswith("pity:")
        }
    return out


def _project_pets(ws: WorldState) -> list[PetRead]:
    return [
        PetRead(
            id=p.id,
            name=p.name,
            breed=p.breed,
            emoji=p.emoji,
            age=p.age,
            health=p.health,
            craziness=p.craziness,
        )
        for p in ws.pets
    ]


def _safe_asset_type(raw: str) -> AssetType:
    try:
        return AssetType(raw.lower())
    except ValueError:
        return AssetType.ELECTRONICS


def _safe_investment_type(raw: str) -> InvestmentType:
    try:
        return InvestmentType(raw.lower())
    except ValueError:
        return InvestmentType.STOCK


def _project_assets(ws: WorldState, cid: uuid.UUID) -> list[AssetRead]:
    out: list[AssetRead] = []
    for p in ws.properties:
        out.append(AssetRead(id=uuid.UUID(p.id), character_id=cid, type=AssetType.HOUSE, name=p.name, current_value=liquidation_value(p)))
    for v in ws.vehicles:
        out.append(AssetRead(id=uuid.UUID(v.id), character_id=cid, type=AssetType.VEHICLE, name=v.name, current_value=liquidation_value(v)))
    for j in ws.jewelry:
        out.append(AssetRead(id=uuid.UUID(j.id), character_id=cid, type=AssetType.JEWELRY, name=j.name, current_value=liquidation_value(j)))
    for m in ws.misc_assets:
        out.append(AssetRead(id=uuid.UUID(m.id), character_id=cid, type=_safe_asset_type(m.type), name=m.name, current_value=liquidation_value(m)))
    return out


def project_character_summary(char: Character) -> CharacterSummary:
    return CharacterSummary(
        id=char.id,
        first_name=char.first_name,
        last_name=char.last_name,
        gender=char.gender,
        country=char.country,
        state=char.state,
        age=char.age,
        stage=char.stage,
        alive=char.alive,
        cash=char.cash,
        job_title=char.job_title,
        avatar_url=char.avatar_url,
    )


def project_character_read(ws: WorldState, *, user_id: uuid.UUID | None = None) -> dict[str, Any]:
    """Project full CharacterRead JSON dict purely from an in-memory WorldState."""
    c = ws.char
    cid = uuid.UUID(c.id)
    uid = user_id or uuid.UUID(int=0)
    ctx = RuntimeContext.from_world_state(ws, deep_copy=False)
    enterprises = selfy_engine.project_enterprises_read(ctx) if c.alive else []
    capabilities = selfy_engine.get_capabilities(ctx)
    return CharacterRead(
        id=cid,
        user_id=uid,
        first_name=c.first_name,
        last_name=c.last_name,
        gender=Gender(c.gender),
        country=c.country,
        state=c.state,
        age=c.age,
        stage=Stage(c.stage),
        alive=c.alive,
        cash=c.cash,
        body=c.body,
        mind=c.mind,
        joy=c.joy,
        appeal=c.appeal,
        savvy=c.savvy,
        marital_status=MaritalStatus(c.marital_status),
        fertility=c.fertility,
        immunity=c.immunity,
        discipline=c.discipline,
        sociability=c.sociability,
        karma=c.karma,
        grades=c.grades,
        university_tier=c.university_tier,
        job_title=c.job_title,
        salary=c.salary,
        avatar_url=c.avatar_url,
        tags=list(c.tags),
        game_state=sanitize_game_state_for_client(ws),
        investments=[
            InvestmentRead(
                id=uuid.UUID(i.id),
                character_id=cid,
                type=_safe_investment_type(i.type),
                name=i.name,
                purchase_price=i.purchase_price,
                current_value=investment_liquidation_value(i, ws.flags.get("market_prices")),
                purchased_at_age=i.purchased_at_age,
            )
            for i in ws.investments
        ],
        assets=_project_assets(ws, cid),
        debts=[
            DebtRead(
                id=uuid.UUID(d.id),
                character_id=cid,
                type=DebtType(d.type.lower()),
                principal=d.principal,
                remaining_balance=d.remaining_balance,
                interest_rate=d.interest_rate,
                linked_asset_id=d.linked_asset_id,
            )
            for d in ws.debts
        ],
        pets=_project_pets(ws),
        capabilities=capabilities,
        enterprises=[EnterpriseRead(**e) for e in enterprises],
    ).model_dump(mode="json")


def build_context(char: Character, session, npc_id: str | None = None) -> RuntimeContext:
    """Build an isolated working RuntimeContext from Character.world_state."""
    ws = load_world_state(char, session)
    return RuntimeContext.from_world_state(ws, npc_id=str(npc_id) if npc_id is not None else None, deep_copy=True)


def _enrich_text(text: str, tone: str, key_prefix: str, session, bg_tasks: BackgroundTasks) -> str:
    if not text:
        return text
    text_hash = hashlib.sha1(text.encode("utf-8")).hexdigest()[:8]
    event_id = f"{key_prefix}:{text_hash}"
    return resolve_flavor(event_id, text, tone, session, bg_tasks, generator=generate_flavor)


def _build_scenarios_out(result: EngineResult, ws: WorldState, session, bg_tasks: BackgroundTasks) -> list[dict[str, Any]]:
    scenarios_out: list[dict[str, Any]] = []
    for pop in result.popups:
        text = _enrich_text(pop.text, pop.tone, pop.id, session, bg_tasks) if pop.enrich else pop.text
        scenarios_out.append({
            "id": pop.id,
            "title": pop.title,
            "text_base": text,
            "icon": pop.icon,
            "choices": [c.model_dump() for c in pop.choices],
            "blocking": pop.blocking,
            "npc_id": pop.npc_id,
        })
    active = ws.pending_prompt
    if active is not None and active.choices:
        existing = next((item for item in scenarios_out if item.get("id") == active.event_id), None)
        if existing is None:
            scenarios_out.append({
                "id": active.event_id,
                "title": active.title,
                "text_base": active.text,
                "icon": active.icon,
                "choices": [c.model_dump() for c in active.choices],
                "blocking": active.blocking,
                "npc_id": active.npc_id,
            })
        elif not existing.get("choices"):
            existing["choices"] = [c.model_dump() for c in active.choices]
            existing["blocking"] = active.blocking
            existing["npc_id"] = active.npc_id
    if active is not None:
        for item in scenarios_out:
            if item.get("id") != active.event_id:
                item["choices"] = []
                item["blocking"] = False
    return scenarios_out


async def commit_engine_result(
    result: EngineResult,
    char: Character,
    session,
    bg_tasks: BackgroundTasks,
    *,
    extra: dict[str, Any] | None = None,
    commit: bool = True,
) -> dict[str, Any]:
    """Commit a finalized EngineResult's WorldState, LifeEvents, and pool-free eulogy."""
    if result.error:
        raise HTTPException(status_code=result.error_status, detail=result.error)

    ws: WorldState = result.world_state if isinstance(result.world_state, WorldState) else load_world_state(char, session)
    sync_char_headers(char, ws)
    session.info[f"ws:{char.id}"] = ws
    session.add(char)

    scenarios_out = _build_scenarios_out(result, ws, session, bg_tasks)

    new_events_models: list[LifeEvent] = []
    display_text_by_id: dict[str, str] = {}
    for mem in result.memories:
        display_text = (
            _enrich_text(mem.text, mem.tone, mem.enrich_key or "mem", session, bg_tasks)
            if mem.enrich else mem.text
        )
        if mem.text:
            evt = LifeEvent(char_id=char.id, age=ws.char.age, text=mem.text)
            session.add(evt)
            new_events_models.append(evt)
            display_text_by_id[str(evt.id)] = display_text

    # Pool-free 2-step inline eulogy on death (zero DB connection held during Gemini call)
    if result.meta.get("died"):
        user = session.get(User, char.user_id)
        if user and user.active_character_id == char.id:
            user.active_character_id = None
            session.add(user)
        char_id = char.id
        char_name = f"{ws.char.first_name} {ws.char.last_name}".strip()
        char_age = ws.char.age
        session.flush()
        milestones = select_milestone_memories(char_id, session, limit=20)
        if commit:
            session.commit()

        eulogy = await generate_eulogy_from_context(char_name, char_age, milestones)
        if eulogy and commit:
            # Because expire_on_commit=False, expire + populate_existing + FOR UPDATE avoids stale writes
            session.expire(char)
            fresh_char = session.exec(
                select(Character)
                .where(Character.id == char_id)
                .execution_options(populate_existing=True)
                .with_for_update()
            ).first()
            if fresh_char is not None and fresh_char.world_state is not None:
                fresh_ws = selfy_engine.upgrade_world_state(fresh_char.world_state)
                fresh_ws.flags["eulogy"] = eulogy
                sync_char_headers(fresh_char, fresh_ws)
                session.add(fresh_char)
                evt = LifeEvent(char_id=char_id, age=char_age, text=eulogy)
                session.add(evt)
                new_events_models.append(evt)
                display_text_by_id[str(evt.id)] = eulogy
                session.info[f"ws:{char_id}"] = fresh_ws
                ws = fresh_ws
                session.commit()
    elif commit:
        session.commit()

    primary = scenarios_out[0] if scenarios_out else {"title": "", "text_base": "", "icon": "auto_awesome"}
    follow_ups = scenarios_out[1:] if len(scenarios_out) > 1 else []

    response: dict[str, Any] = {
        "title": primary["title"],
        "body": primary["text_base"],
        "icon": primary.get("icon", "auto_awesome"),
        "success": result.success,
        "character": project_character_read(ws, user_id=char.user_id),
        "scenarios": scenarios_out,
        "follow_up_scenarios": follow_ups,
        "new_events": [
            {"id": str(e.id), "age": e.age, "text": display_text_by_id.get(str(e.id), e.text)}
            for e in new_events_models
        ],
    }
    if result.roll is not None:
        response["roll"] = result.roll.model_dump()
    if result.meta:
        response.update({k: v for k, v in result.meta.items() if k not in ("rate_key", "rate_keys")})
    if extra:
        response.update(extra)
    return response
