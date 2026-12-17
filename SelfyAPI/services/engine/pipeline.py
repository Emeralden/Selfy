"""resolve_and_persist — the one pipeline for engine ↔ API interactions.

Every action endpoint follows the same 6 steps:
  1. Call engine
  2. Check for errors
  3. Apply stat/tag/NPC changes to models
  4. LLM-enrich event text
  5. Log LifeEvent + persist to DB
  6. Return {title, body, ...extras}

This helper encapsulates all of them. Routers just fetch the char,
build the payload, and call resolve_and_persist().
"""

import hashlib
from typing import Any

from fastapi import BackgroundTasks, HTTPException
from sqlmodel import select

from SelfyAPI.constants import CURRENT_COHORT_TAG
from SelfyAPI.models.character import Character, MaritalStatus
from SelfyAPI.models.event import LifeEvent
from SelfyAPI.models.npc import NPC, NPCRole
from SelfyAPI.services.director import embed_and_save
from SelfyAPI.services.engine import client as engine
from SelfyAPI.services.engine.payload import (
    apply_npc_changes,
    apply_stat_changes,
)
from SelfyAPI.services.scenarios import enrich_event


def apply_engine_effects(
    result: dict,
    char: Character,
    session,
    *,
    npc: NPC | None = None,
    apply_stats: bool = True,
    apply_tags: bool = True,
) -> bool:
    """Apply stat, tag, NPC, marital, and collateral changes from an engine result."""
    if apply_stats:
        apply_stat_changes(char, result.get("stat_changes", {}))

    if apply_tags:
        for tag in result.get("tags_granted", []):
            if tag not in (char.tags or []):
                char.tags = list(char.tags or []) + [tag]

    npc_deleted = False
    if npc is not None:
        apply_npc_changes(npc, result.get("npc_changes", {}))
        if apply_stats:
            if result.get("unfriend"):
                if CURRENT_COHORT_TAG in (npc.tags or []):
                    npc.role = NPCRole.CLASSMATE
                    npc.is_significant = False
                else:
                    session.delete(npc)
                    npc_deleted = True
            else:
                if result.get("role_change"):
                    if npc.role == NPCRole.CLASSMATE and CURRENT_COHORT_TAG not in (npc.tags or []):
                        npc.tags = list(npc.tags or []) + [CURRENT_COHORT_TAG]
                    npc.role = NPCRole(result["role_change"])
                if result.get("mark_significant"):
                    npc.is_significant = True

    if apply_stats:
        marital_status = result.get("marital_status")
        if marital_status == MaritalStatus.MARRIED.value:
            char.marital_status = MaritalStatus.MARRIED
        elif marital_status == MaritalStatus.RELATIONSHIP.value and char.marital_status == MaritalStatus.SINGLE:
            char.marital_status = MaritalStatus.RELATIONSHIP
        elif marital_status == MaritalStatus.SINGLE.value and char.marital_status in (
            MaritalStatus.RELATIONSHIP,
            MaritalStatus.MARRIED,
        ):
            partner_query = select(NPC).where(
                NPC.char_id == char.id,
                NPC.alive == True,
                NPC.role.in_([NPCRole.BOYFRIEND, NPCRole.GIRLFRIEND]),
            )
            if npc is not None:
                partner_query = partner_query.where(NPC.id != npc.id)
            if not session.exec(partner_query).first():
                char.marital_status = MaritalStatus.SINGLE

        for entry in result.get("collateral_npcs") or []:
            target_roles = []
            for role_name in entry.get("roles", []):
                try:
                    target_roles.append(NPCRole(role_name))
                except ValueError:
                    continue
            if not target_roles:
                continue
            targets = session.exec(
                select(NPC).where(
                    NPC.char_id == char.id,
                    NPC.alive == True,
                    NPC.role.in_(target_roles),
                )
            ).all()
            deltas = entry.get("apply", {})
            for target in targets:
                for stat, delta in deltas.items():
                    if hasattr(target, stat):
                        current = getattr(target, stat)
                        base = 50 if current is None else current
                        setattr(target, stat, max(0, min(100, base + delta)))
                session.add(target)

    return npc_deleted


async def resolve_and_persist(
    *,
    engine_type: str,
    engine_payload: dict,
    char: Character,
    session,
    redis,
    bg_tasks: BackgroundTasks,
    # ── Optional ──────────────────────────────────────────────────────────────
    apply_stats: bool = True,
    apply_tags: bool = True,
    npc: NPC | None = None,           # pass to also apply npc_changes + persist npc
    extra_models: list | None = None,  # any additional SQLModel objects to session.add()
    extra_response: dict | None = None, # merged into the return dict (static values)
    result_fields: list[str] | None = None, # engine result keys to forward to caller
) -> dict:
    """Call the engine, apply results, enrich text, log + persist.

    Args:
        result_fields: engine result keys to include in the response
                       e.g. ["success", "roll", "npc_changes"]

    Returns: {"title": ..., "body": ..., **extra_response, **result_fields}
    Raises:  HTTPException(400) if engine returns an error.
    """
    result = await engine.resolve(engine_type, engine_payload)

    if "error" in result:
        raise HTTPException(status_code=400, detail=result["error"])

    # ── Apply stat / tag / NPC changes ────────────────────────────────────────
    npc_deleted = apply_engine_effects(
        result,
        char,
        session,
        npc=npc,
        apply_stats=apply_stats,
        apply_tags=apply_tags,
    )

    # ── LLM enrichment ────────────────────────────────────────────────────────
    base_text = result.get("text", "")
    text_hash = hashlib.sha1(base_text.encode("utf-8")).hexdigest()[:8]
    event: dict[str, Any] = {
        "id":        f"{engine_payload.get('action_id') or engine_type}:{text_hash}",
        "version":   "1.0",
        "text_base": base_text,
        "title":     result.get("title", ""),
    }
    await enrich_event(event, result.get("tone", "neutral"), redis, bg_tasks)

    # ── Log LifeEvent + persist ────────────────────────────────────────────────
    log_entry = LifeEvent(
        char_id=char.id,
        age=char.age,
        text=event["text_base"],
    )
    session.add(log_entry)
    follow_ups = (result.get("follow_up_scenarios") or []) if apply_stats else []
    extra_events = []
    for sc in follow_ups:
        sc_text = sc.get("text_base", "")
        if sc_text:
            sc_evt = LifeEvent(char_id=char.id, age=char.age, text=sc_text)
            session.add(sc_evt)
            extra_events.append(sc_evt)

    session.add(char)
    if npc is not None and not npc_deleted:
        session.add(npc)
    for m in (extra_models or []):
        session.add(m)
    session.commit()
    session.refresh(log_entry)
    bg_tasks.add_task(embed_and_save, log_entry.id)
    for sc_evt in extra_events:
        session.refresh(sc_evt)
        bg_tasks.add_task(embed_and_save, sc_evt.id)

    # ── Return ────────────────────────────────────────────────────────────────
    response: dict[str, Any] = {
        "title": event["title"],
        "body":  event["text_base"],
    }
    if npc_deleted:
        response["deleted"] = True
    if result.get("unfriend"):
        response["unfriend"] = True
    if extra_response:
        response.update(extra_response)
    for key in (result_fields or []):
        response[key] = follow_ups if key == "follow_up_scenarios" else result.get(key)
    return response
