"""Single bridge between SelfyAPI (DB/Redis/LLM) and in-process selfy_engine.

Responsibilities:
  1. build_context(char, session, npc?) -> WorldContext
  2. check_rate_limit(char, key, limit) -> bool (backed by char.game_state.yearly_counts)
  3. apply_outcome(outcome, char, session, redis, bg_tasks) -> response dict
"""

from __future__ import annotations

import copy
import hashlib
import uuid
from typing import Any

from fastapi import BackgroundTasks, HTTPException
from sqlmodel import select
from selfy_engine import (
    AssetContext,
    CharContext,
    DebtContext,
    EngineOutcome,
    InvestmentContext,
    NpcContext,
    SkillContext,
    WorldContext,
)

from SelfyAPI.constants import CURRENT_COHORT_TAG
from SelfyAPI.models.character import Character, Gender, MaritalStatus, Stage
from SelfyAPI.models.event import LifeEvent
from SelfyAPI.models.finances import Asset, AssetType, Debt, DebtType, Investment, InvestmentType
from SelfyAPI.models.npc import NPC, NPCRole
from SelfyAPI.models.skill import CharacterSkill
from SelfyAPI.models.user import User
from SelfyAPI.services.director import embed_and_save, generate_eulogy
from SelfyAPI.services.llm import generate_flavor
from SelfyAPI.services.social import purge_npcs, spawn_npcs_from_op


def _ensure_game_state(char: Character) -> dict[str, Any]:
    gs = copy.deepcopy(char.game_state or {})
    gs.setdefault("counters", {})
    gs.setdefault("yearly_counters", {})
    gs.setdefault("yearly_counts", {})
    gs.setdefault("flags", {})
    gs.setdefault("seen_events", {})
    gs.setdefault("scheduled", [])
    return gs


def _npc_to_ctx(npc: NPC) -> NpcContext:
    return NpcContext(
        id=str(npc.id),
        first_name=npc.first_name,
        last_name=npc.last_name,
        age=npc.age,
        gender=npc.gender.value if hasattr(npc.gender, "value") else str(npc.gender),
        role=npc.role.value if hasattr(npc.role, "value") else str(npc.role),
        alive=npc.alive,
        temperament=npc.temperament,
        affection=npc.affection,
        trust=npc.trust,
        respect=npc.respect,
        resentment=npc.resentment,
        is_significant=npc.is_significant,
        tags=list(npc.tags or []),
    )


def build_context(char: Character, session, npc: NPC | None = None) -> WorldContext:
    """Build a complete WorldContext snapshot from DB models in one clean pass."""
    npcs = session.exec(select(NPC).where(NPC.char_id == char.id)).all()
    investments = session.exec(select(Investment).where(Investment.character_id == char.id)).all()
    assets = session.exec(select(Asset).where(Asset.character_id == char.id)).all()
    debts = session.exec(select(Debt).where(Debt.character_id == char.id)).all()
    skills = session.exec(select(CharacterSkill).where(CharacterSkill.character_id == char.id)).all()

    gs = _ensure_game_state(char)
    # Back-compat migration: mirror any legacy Club_* / Drop_Year / Result_Pending / Expelled tags cleanly
    tags = list(char.tags or [])
    if not gs.get("active_club"):
        legacy_club = next((t for t in tags if t.startswith("Club_")), None)
        if legacy_club:
            gs["active_club"] = legacy_club.removeprefix("Club_").lower()
    if "Drop_Year" in tags and not gs["flags"].get("drop_year_used"):
        gs["flags"]["drop_year_used"] = True
    if "Result_Pending" in tags and not gs["flags"].get("result_pending"):
        gs["flags"]["result_pending"] = True
    if "Expelled" in tags and not gs["flags"].get("expelled"):
        gs["flags"]["expelled"] = True

    char_ctx = CharContext(
        id=str(char.id),
        first_name=char.first_name,
        last_name=char.last_name,
        gender=char.gender.value if hasattr(char.gender, "value") else str(char.gender),
        country=char.country,
        state=char.state,
        age=char.age,
        stage=char.stage.value if hasattr(char.stage, "value") else str(char.stage),
        alive=char.alive,
        marital_status=char.marital_status.value if hasattr(char.marital_status, "value") else str(char.marital_status),
        cash=char.cash,
        salary=char.salary,
        job_title=char.job_title,
        university_tier=char.university_tier,
        avatar_url=char.avatar_url,
        body=char.body,
        mind=char.mind,
        joy=char.joy,
        appeal=char.appeal,
        savvy=char.savvy,
        fertility=char.fertility,
        immunity=char.immunity,
        discipline=char.discipline,
        sociability=char.sociability,
        karma=char.karma,
        grades=char.grades,
        tags=tags,
        game_state=gs,
    )

    return WorldContext(
        char=char_ctx,
        npc=_npc_to_ctx(npc) if npc is not None else None,
        npcs=[_npc_to_ctx(n) for n in npcs],
        investments=[
            InvestmentContext(
                id=str(i.id), type=i.type.value, name=i.name,
                purchase_price=i.purchase_price, current_value=i.current_value,
                purchased_at_age=i.purchased_at_age,
            )
            for i in investments
        ],
        assets=[
            AssetContext(id=str(a.id), type=a.type.value, name=a.name, current_value=a.current_value)
            for a in assets
        ],
        debts=[
            DebtContext(
                id=str(d.id), type=d.type.value, principal=d.principal,
                remaining_balance=d.remaining_balance, interest_rate=d.interest_rate,
            )
            for d in debts
        ],
        skills=[
            SkillContext(category_id=s.category_id, option_id=s.option_id, level=s.level)
            for s in skills
        ],
    )


def check_and_record_rate_limit(char: Character, rate_key: str, limit: int) -> bool:
    """Check and increment per-year action count inside char.game_state (auto-resets on Age-Up)."""
    if limit <= 0:
        return True
    gs = _ensure_game_state(char)
    counts = gs["yearly_counts"]
    used = int(counts.get(rate_key, 0))
    if used >= limit:
        return False
    counts[rate_key] = used + 1
    char.game_state = gs
    return True


async def _enrich_text(
    text: str, tone: str, key_prefix: str, redis, bg_tasks: BackgroundTasks
) -> str:
    """Optional Redis-cached LLM flavor rewrite (non-blocking background refresh)."""
    if not text or redis is None:
        return text
    text_hash = hashlib.sha1(text.encode("utf-8")).hexdigest()[:8]
    event_id = f"{key_prefix}:{text_hash}"
    cache_key = f"event:{event_id}:{tone}:v1.0"
    try:
        cached = await redis.get(cache_key)
    except Exception:
        cached = None
    if cached:
        return cached
    bg_tasks.add_task(generate_flavor, event_id, "1.0", text, tone, redis)
    return text


async def apply_outcome(
    outcome: EngineOutcome,
    char: Character,
    session,
    redis,
    bg_tasks: BackgroundTasks,
    *,
    npc: NPC | None = None,
    commit: bool = True,
) -> dict[str, Any]:
    """THE single atomic committer translating EngineOutcome -> Postgres + Events + Response."""
    if outcome.error:
        raise HTTPException(status_code=outcome.error_status, detail=outcome.error)

    gs = _ensure_game_state(char)
    tags = list(char.tags or [])

    # Pre-index related entities for fast mutation
    npcs_by_id: dict[str, NPC] = {
        str(n.id): n for n in session.exec(select(NPC).where(NPC.char_id == char.id)).all()
    }
    if npc is not None:
        npcs_by_id[str(npc.id)] = npc

    inv_by_id = {
        str(i.id): i for i in session.exec(select(Investment).where(Investment.character_id == char.id)).all()
    }
    asset_by_id = {
        str(a.id): a for a in session.exec(select(Asset).where(Asset.character_id == char.id)).all()
    }
    debt_by_id = {
        str(d.id): d for d in session.exec(select(Debt).where(Debt.character_id == char.id)).all()
    }
    skills_by_key = {
        (s.category_id, s.option_id): s
        for s in session.exec(select(CharacterSkill).where(CharacterSkill.character_id == char.id)).all()
    }

    npc_deleted = False
    unfriended = False
    spawned_popups: list[dict[str, Any]] = []
    spawned_memories: list[str] = []

    # ── Execute all atomic ops ────────────────────────────────────────────────
    for op in outcome.ops:
        if op.op == "stat":
            for stat, delta in op.deltas.items():
                if hasattr(char, stat):
                    setattr(char, stat, getattr(char, stat) + int(delta))

        elif op.op == "cash":
            char.cash += int(op.delta)

        elif op.op == "set":
            for field, val in op.fields.items():
                if field == "stage" and val is not None:
                    char.stage = Stage(val)
                elif field == "marital_status" and val is not None:
                    char.marital_status = MaritalStatus(val)
                elif hasattr(char, field):
                    setattr(char, field, val)

        elif op.op == "tag":
            for t in op.add:
                if t not in tags:
                    tags.append(t)
            if op.remove:
                tags = [t for t in tags if t not in op.remove]

        elif op.op == "counter":
            bucket = gs["yearly_counters"] if op.scope == "year" else gs["counters"]
            cur = int(bucket.get(op.key, 0))
            val = op.set_value if op.set_value is not None else (cur + (op.add or 0))
            if op.max_val is not None:
                val = min(op.max_val, val)
            if op.min_val is not None:
                val = max(op.min_val, val)
            bucket[op.key] = val

        elif op.op == "state":
            if op.reset_yearly:
                gs["yearly_counts"] = {}
                gs["yearly_counters"] = {}
            for k, v in op.set_flags.items():
                gs["flags"][k] = v
            for k in op.delete_flags:
                gs["flags"].pop(k, None)
            if op.clear_active_club:
                gs["active_club"] = None
                tags = [t for t in tags if not t.startswith("Club_")]
            elif op.active_club is not None:
                gs["active_club"] = op.active_club
            if op.mark_seen_event:
                gs["seen_events"][op.mark_seen_event] = int(gs["seen_events"].get(op.mark_seen_event, 0)) + 1

        elif op.op == "npc":
            targets: list[NPC] = []
            if op.target_id and op.target_id in npcs_by_id:
                targets = [npcs_by_id[op.target_id]]
            elif op.target_roles:
                role_set = set(op.target_roles)
                targets = [
                    n for n in npcs_by_id.values()
                    if n.role.value in role_set and (not op.alive_only or n.alive)
                ]

            for target in targets:
                if op.age_delta:
                    target.age += op.age_delta
                for stat, delta in op.stat_deltas.items():
                    if hasattr(target, stat):
                        cur = getattr(target, stat)
                        base = 50 if cur is None else cur
                        setattr(target, stat, max(0, min(100, base + delta)))
                if op.alive is not None:
                    target.alive = op.alive

                if op.unfriend:
                    unfriended = True
                    if CURRENT_COHORT_TAG in (target.tags or []):
                        target.role = NPCRole.CLASSMATE
                        target.is_significant = False
                        session.add(target)
                    else:
                        session.delete(target)
                        npcs_by_id.pop(str(target.id), None)
                        if npc is not None and target.id == npc.id:
                            npc_deleted = True
                    continue

                if op.role_change:
                    if target.role == NPCRole.CLASSMATE and CURRENT_COHORT_TAG not in (target.tags or []):
                        target.tags = list(target.tags or []) + [CURRENT_COHORT_TAG]
                    target.role = NPCRole(op.role_change)
                if op.mark_significant:
                    target.is_significant = True
                session.add(target)

        elif op.op == "spawn_npc":
            created = await spawn_npcs_from_op(char, session, op)
            for new_npc in created:
                npcs_by_id[str(new_npc.id)] = new_npc
                if op.memory_template:
                    is_male = new_npc.gender == Gender.MALE
                    word = (
                        ("brother" if is_male else "sister")
                        if op.template == "sibling"
                        else ("boy" if is_male else "girl")
                    )
                    text = op.memory_template.format(
                        first_name=new_npc.first_name,
                        last_name=new_npc.last_name,
                        full_name=f"{new_npc.first_name} {new_npc.last_name}".strip(),
                        age=new_npc.age,
                        word=word,
                    )
                    spawned_memories.append(text)
                    if op.popup_title:
                        spawned_popups.append({
                            "id": f"spawn_{op.template}_{new_npc.id}",
                            "title": op.popup_title,
                            "text_base": text,
                            "icon": op.popup_icon or "auto_awesome",
                            "choices": [],
                            "blocking": False,
                        })

        elif op.op == "purge_npcs":
            purge_npcs(char, session, roles=op.roles, only_non_significant=op.only_non_significant, commit=False)

        elif op.op == "finance":
            p = op.payload
            if op.kind == "add_asset":
                session.add(Asset(
                    character_id=char.id,
                    type=AssetType(p["type"]),
                    name=p["name"],
                    current_value=int(p["current_value"]),
                ))
            elif op.kind == "add_investment":
                session.add(Investment(
                    character_id=char.id,
                    type=InvestmentType(p["type"]),
                    name=p["name"],
                    purchase_price=int(p["purchase_price"]),
                    current_value=int(p["current_value"]),
                    purchased_at_age=int(p["purchased_at_age"]),
                ))
            elif op.kind == "add_debt":
                session.add(Debt(
                    character_id=char.id,
                    type=DebtType(p["type"]),
                    principal=int(p["principal"]),
                    remaining_balance=int(p["remaining_balance"]),
                    interest_rate=float(p["interest_rate"]),
                ))
            elif op.kind == "update_investment":
                if inv := inv_by_id.get(p["id"]):
                    inv.current_value = int(p["current_value"])
                    session.add(inv)
            elif op.kind == "delete_investment":
                if inv := inv_by_id.pop(p["id"], None):
                    session.delete(inv)
            elif op.kind == "update_asset":
                if asset := asset_by_id.get(p["id"]):
                    asset.current_value = int(p["current_value"])
                    session.add(asset)
            elif op.kind == "update_debt":
                if debt := debt_by_id.get(p["id"]):
                    debt.remaining_balance = int(p["remaining_balance"])
                    session.add(debt)
            elif op.kind == "delete_debt":
                if debt := debt_by_id.pop(p["id"], None):
                    session.delete(debt)

        elif op.op == "skill":
            skey = (op.category_id, op.option_id)
            if op.kind == "enroll":
                sk = CharacterSkill(
                    character_id=char.id,
                    category_id=op.category_id,
                    option_id=op.option_id,
                    level=op.level,
                )
                session.add(sk)
                skills_by_key[skey] = sk
            elif op.kind == "set_level":
                if sk := skills_by_key.get(skey):
                    sk.level = op.level
                    session.add(sk)
            elif op.kind == "drop":
                if sk := skills_by_key.pop(skey, None):
                    session.delete(sk)

        elif op.op == "schedule":
            if op.action == "add":
                gs["scheduled"].append({
                    "schedule_id": op.schedule_id,
                    "fire_at_age": op.fire_at_age,
                    "event_id": op.event_id,
                    "npc_id": op.npc_id,
                    "if_npc_alive": op.if_npc_alive,
                    "if_female_alive": op.if_female_alive,
                    "data": op.data,
                })
            elif op.action == "remove":
                gs["scheduled"] = [s for s in gs["scheduled"] if s.get("schedule_id") != op.schedule_id]

    # Record optional rate key (used by skills.effort)
    if rate_key := outcome.meta.get("rate_key"):
        gs["yearly_counts"][rate_key] = int(gs["yearly_counts"].get(rate_key, 0)) + 1

    # Pending interactive prompt persistence
    if outcome.clear_pending_prompt:
        gs["pending_prompt"] = None
    if outcome.pending_prompt is not None:
        gs["pending_prompt"] = outcome.pending_prompt.model_dump()

    # Handle character death (deactivate active pointer + generate eulogy)
    if outcome.meta.get("died"):
        user = session.get(User, char.user_id)
        if user and user.active_character_id == char.id:
            user.active_character_id = None
            session.add(user)
        try:
            eulogy = await generate_eulogy(
                char.id, f"{char.first_name} {char.last_name}".strip(), char.age, session
            )
            if eulogy:
                spawned_memories.append(eulogy)
        except Exception:
            pass
        if redis is not None:
            async def _clear_dead_redis(cid: uuid.UUID):
                try:
                    await redis.delete(f"used_names:{cid}")
                    await redis.delete(f"used_avatars:{cid}")
                except Exception:
                    pass
            bg_tasks.add_task(_clear_dead_redis, char.id)

    # Re-assign JSON columns so SQLAlchemy always marks them dirty
    char.tags = tags
    char.game_state = gs
    session.add(char)

    # ── Enrich popups & log LifeEvents ────────────────────────────────────────
    scenarios_out: list[dict[str, Any]] = []
    for pop in outcome.popups:
        text = (
            await _enrich_text(pop.text, pop.tone, pop.id, redis, bg_tasks)
            if pop.enrich else pop.text
        )
        scenarios_out.append({
            "id": pop.id,
            "title": pop.title,
            "text_base": text,
            "icon": pop.icon,
            "choices": [c.model_dump() for c in pop.choices],
            "blocking": pop.blocking,
            "npc_id": pop.npc_id,
        })
    scenarios_out.extend(spawned_popups)

    new_events_models: list[LifeEvent] = []
    for mem in outcome.memories:
        text = (
            await _enrich_text(mem.text, mem.tone, mem.enrich_key or "mem", redis, bg_tasks)
            if mem.enrich else mem.text
        )
        if text:
            evt = LifeEvent(char_id=char.id, age=char.age, text=text)
            session.add(evt)
            new_events_models.append(evt)

    for text in spawned_memories:
        if text:
            evt = LifeEvent(char_id=char.id, age=char.age, text=text)
            session.add(evt)
            new_events_models.append(evt)

    if commit:
        session.commit()
        for evt in new_events_models:
            session.refresh(evt)
            bg_tasks.add_task(embed_and_save, evt.id)

    primary = scenarios_out[0] if scenarios_out else {"title": "", "text_base": "", "icon": "auto_awesome"}
    follow_ups = scenarios_out[1:] if len(scenarios_out) > 1 else []

    response: dict[str, Any] = {
        "title": primary["title"],
        "body": primary["text_base"],
        "icon": primary.get("icon", "auto_awesome"),
        "success": outcome.success,
        "scenarios": scenarios_out,
        "follow_up_scenarios": follow_ups,
        "new_events": [{"id": str(e.id), "age": e.age, "text": e.text} for e in new_events_models],
    }
    if outcome.roll is not None:
        response["roll"] = outcome.roll.model_dump()
    if npc_deleted:
        response["deleted"] = True
    if unfriended:
        response["unfriend"] = True
    if outcome.meta:
        response.update({k: v for k, v in outcome.meta.items() if k not in ("rate_key",)})
    return response
