"""Single bridge between SelfyAPI (Postgres/LLM) and in-process selfy_engine.

Responsibilities:
  1. build_context(char, session, npc?) -> WorldContext
  2. is_within_rate_limit / record_rate_limit (backed by char.game_state.yearly_counts)
  3. apply_outcome(outcome, char, session, bg_tasks) -> response dict
"""

from __future__ import annotations

import copy
import hashlib
import logging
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
    STAT_FIELDS,
    SkillContext,
    WorldContext,
)

logger = logging.getLogger(__name__)

from SelfyAPI.constants import CURRENT_COHORT_TAG
from SelfyAPI.models.character import Character, Gender, MaritalStatus, Stage
from SelfyAPI.models.event import LifeEvent
from SelfyAPI.models.finances import Asset, AssetType, Debt, DebtType, Investment, InvestmentType
from SelfyAPI.models.npc import NPC, NPCRole
from SelfyAPI.models.skill import CharacterSkill
from SelfyAPI.models.user import User
from SelfyAPI.schemas.character import AssetRead, CharacterRead, DebtRead, InvestmentRead
from SelfyAPI.services.director import embed_and_save, generate_eulogy
from SelfyAPI.services.llm import generate_flavor, resolve_flavor
from SelfyAPI.services.social import purge_npcs, spawn_npcs_from_op


def _ensure_game_state(char: Character) -> dict[str, Any]:
    gs = copy.deepcopy(char.game_state or {})
    gs.setdefault("counters", {})
    gs.setdefault("yearly_counters", {})
    gs.setdefault("yearly_counts", {})
    gs.setdefault("flags", {})
    gs.setdefault("seen_events", {})
    gs.setdefault("scheduled", [])
    gs.setdefault("used_names", [])
    gs.setdefault("used_avatars", [])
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


def _load_world_entities(char: Character, session) -> dict[str, Any]:
    """Load related ORM entities once per request session and cache on session.info."""
    cache_key = f"world:{char.id}"
    cached = session.info.get(cache_key)
    if cached is not None:
        return cached

    npcs = session.exec(select(NPC).where(NPC.char_id == char.id)).all()
    investments = session.exec(select(Investment).where(Investment.character_id == char.id)).all()
    assets = session.exec(select(Asset).where(Asset.character_id == char.id)).all()
    debts = session.exec(select(Debt).where(Debt.character_id == char.id)).all()
    skills = session.exec(select(CharacterSkill).where(CharacterSkill.character_id == char.id)).all()

    bundle = {
        "npcs": npcs,
        "investments": investments,
        "assets": assets,
        "debts": debts,
        "skills": skills,
    }
    session.info[cache_key] = bundle
    return bundle


def _serialize_character_read(
    char: Character,
    investments: list[Investment],
    assets: list[Asset],
    debts: list[Debt],
) -> dict[str, Any]:
    """Build CharacterRead JSON dict from already-loaded ORM lists (zero lazy-load SQL)."""
    return CharacterRead(
        id=char.id,
        user_id=char.user_id,
        first_name=char.first_name,
        last_name=char.last_name,
        gender=char.gender,
        country=char.country,
        state=char.state,
        age=char.age,
        stage=char.stage,
        alive=char.alive,
        cash=char.cash,
        body=char.body,
        mind=char.mind,
        joy=char.joy,
        appeal=char.appeal,
        savvy=char.savvy,
        marital_status=char.marital_status,
        fertility=char.fertility,
        immunity=char.immunity,
        discipline=char.discipline,
        sociability=char.sociability,
        karma=char.karma,
        grades=char.grades,
        university_tier=char.university_tier,
        job_title=char.job_title,
        salary=char.salary,
        avatar_url=char.avatar_url,
        tags=list(char.tags or []),
        game_state=dict(char.game_state or {}),
        investments=[InvestmentRead.model_validate(i) for i in investments],
        assets=[AssetRead.model_validate(a) for a in assets],
        debts=[DebtRead.model_validate(d) for d in debts],
    ).model_dump(mode="json")


def build_context(char: Character, session, npc: NPC | None = None) -> WorldContext:
    """Build a complete WorldContext snapshot from DB models in one clean pass."""
    bundle = _load_world_entities(char, session)
    npcs = bundle["npcs"]
    investments = bundle["investments"]
    assets = bundle["assets"]
    debts = bundle["debts"]
    skills = bundle["skills"]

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


def is_within_rate_limit(char: Character, rate_key: str, limit: int) -> bool:
    """Return True if action has remaining uses this year."""
    if limit <= 0:
        return True
    gs = _ensure_game_state(char)
    return int(gs["yearly_counts"].get(rate_key, 0)) < limit


def record_rate_limit(char: Character, rate_key: str) -> None:
    """Increment per-year action count inside char.game_state."""
    gs = _ensure_game_state(char)
    counts = gs["yearly_counts"]
    counts[rate_key] = int(counts.get(rate_key, 0)) + 1
    char.game_state = gs


def is_precondition_rejection(outcome: EngineOutcome) -> bool:
    """True when an action returned only a broke/ineligible/already-done popup with zero state mutations."""
    if outcome.ops:
        return False
    if not outcome.popups:
        return False
    return all(
        p.icon in ("error", "block", "info")
        or p.id.endswith(("_broke", "_ineligible", "_already", "_no_parents"))
        for p in outcome.popups
    )


def _enrich_text(
    text: str, tone: str, key_prefix: str, session, bg_tasks: BackgroundTasks
) -> str:
    """Instant RAM/Postgres cached LLM flavor rewrite (non-blocking background refresh on miss)."""
    if not text:
        return text
    text_hash = hashlib.sha1(text.encode("utf-8")).hexdigest()[:8]
    event_id = f"{key_prefix}:{text_hash}"
    return resolve_flavor(event_id, text, tone, session, bg_tasks, generator=generate_flavor)


async def apply_outcome(
    outcome: EngineOutcome,
    char: Character,
    session,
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

    # Reuse entities loaded by build_context() in this same request (0 extra SELECTs!)
    bundle = _load_world_entities(char, session)
    npcs_by_id: dict[str, NPC] = {str(n.id): n for n in bundle["npcs"]}
    if npc is not None:
        npcs_by_id[str(npc.id)] = npc

    inv_by_id = {str(i.id): i for i in bundle["investments"]}
    asset_by_id = {str(a.id): a for a in bundle["assets"]}
    debt_by_id = {str(d.id): d for d in bundle["debts"]}
    skills_by_key = {(s.category_id, s.option_id): s for s in bundle["skills"]}

    npc_deleted = False
    unfriended = False
    spawned_popups: list[dict[str, Any]] = []
    spawned_memories: list[str] = []

    # ── Execute all atomic ops ────────────────────────────────────────────────
    for op in outcome.ops:
        if op.op == "stat":
            for stat, delta in op.deltas.items():
                if hasattr(char, stat):
                    setattr(char, stat, max(0, min(100, int(getattr(char, stat)) + int(delta))))

        elif op.op == "cash":
            char.cash += int(op.delta)

        elif op.op == "set":
            for field, val in op.fields.items():
                if field == "stage" and val is not None:
                    char.stage = Stage(val)
                elif field == "marital_status" and val is not None:
                    char.marital_status = MaritalStatus(val)
                elif hasattr(char, field):
                    if field in STAT_FIELDS and isinstance(val, (int, float)):
                        val = max(0, min(100, int(round(val))))
                    setattr(char, field, val)

        elif op.op == "tag":
            if op.remove:
                tags = [t for t in tags if t not in op.remove]
            for t in op.add:
                if t not in tags:
                    tags.append(t)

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
                    try:
                        target.role = NPCRole(op.role_change)
                    except ValueError:
                        logger.warning("Unknown role_change '%s' ignored for NPC %s", op.role_change, target.id)
                if op.mark_significant:
                    target.is_significant = True
                session.add(target)

        elif op.op == "spawn_npc":
            created = spawn_npcs_from_op(char, session, op, gs=gs, source_npc=npc)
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
            purge_role_set = set(op.roles)
            for nid in list(npcs_by_id.keys()):
                cand = npcs_by_id[nid]
                if cand.role.value in purge_role_set and (not op.only_non_significant or not cand.is_significant):
                    npcs_by_id.pop(nid, None)
                    if npc is not None and cand.id == npc.id:
                        npc_deleted = True

        elif op.op == "finance":
            p = op.payload
            if op.kind == "add_asset":
                new_asset = Asset(
                    character_id=char.id,
                    type=AssetType(p["type"]),
                    name=p["name"],
                    current_value=int(p["current_value"]),
                )
                session.add(new_asset)
                asset_by_id[str(new_asset.id)] = new_asset
            elif op.kind == "add_investment":
                new_inv = Investment(
                    character_id=char.id,
                    type=InvestmentType(p["type"]),
                    name=p["name"],
                    purchase_price=int(p["purchase_price"]),
                    current_value=int(p["current_value"]),
                    purchased_at_age=int(p["purchased_at_age"]),
                )
                session.add(new_inv)
                inv_by_id[str(new_inv.id)] = new_inv
            elif op.kind == "add_debt":
                raw_debt_type = str(p["type"])
                try:
                    debt_type_enum = DebtType(raw_debt_type.lower())
                except ValueError:
                    debt_type_enum = DebtType[raw_debt_type.upper()]
                new_debt = Debt(
                    character_id=char.id,
                    type=debt_type_enum,
                    principal=int(p["principal"]),
                    remaining_balance=int(p["remaining_balance"]),
                    interest_rate=float(p["interest_rate"]),
                )
                session.add(new_debt)
                debt_by_id[str(new_debt.id)] = new_debt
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
            elif op.kind == "delete_asset":
                if asset := asset_by_id.pop(p["id"], None):
                    session.delete(asset)
                rented = list(gs["flags"].get("rented_assets") or [])
                if p["id"] in rented:
                    gs["flags"]["rented_assets"] = [rid for rid in rented if rid != p["id"]]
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
                gs["flags"]["eulogy"] = eulogy
                spawned_memories.append(eulogy)
        except Exception:
            pass

    # Re-assign JSON columns so SQLAlchemy always marks them dirty
    char.tags = tags
    char.game_state = gs
    session.add(char)

    # ── Enrich popups & log LifeEvents ────────────────────────────────────────
    scenarios_out: list[dict[str, Any]] = []
    for pop in outcome.popups:
        text = (
            _enrich_text(pop.text, pop.tone, pop.id, session, bg_tasks)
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
            _enrich_text(mem.text, mem.tone, mem.enrich_key or "mem", session, bg_tasks)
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

    # Keep request-level session cache in sync for any follow-up calls on the same session
    session.info[f"world:{char.id}"] = {
        "npcs": list(npcs_by_id.values()),
        "investments": list(inv_by_id.values()),
        "assets": list(asset_by_id.values()),
        "debts": list(debt_by_id.values()),
        "skills": list(skills_by_key.values()),
    }

    if commit:
        session.commit()
        for evt in new_events_models:
            # UUID primary keys are generated client-side; no session.refresh() round-trip needed.
            bg_tasks.add_task(embed_and_save, evt.id)

    primary = scenarios_out[0] if scenarios_out else {"title": "", "text_base": "", "icon": "auto_awesome"}
    follow_ups = scenarios_out[1:] if len(scenarios_out) > 1 else []

    response: dict[str, Any] = {
        "title": primary["title"],
        "body": primary["text_base"],
        "icon": primary.get("icon", "auto_awesome"),
        "success": outcome.success,
        "character": _serialize_character_read(
            char,
            list(inv_by_id.values()),
            list(asset_by_id.values()),
            list(debt_by_id.values()),
        ),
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
