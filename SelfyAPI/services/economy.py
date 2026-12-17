"""Economy service — DB orchestration & thin engine client wrapper for Bazaar, Estate & Leisure."""

import uuid

from fastapi import HTTPException

from SelfyAPI.models.character import Character
from SelfyAPI.models.finances import Asset, AssetType, Debt, DebtType, Investment, InvestmentType
from SelfyAPI.models.npc import NPCRole
from SelfyAPI.services.engine import client as engine
from SelfyAPI.services.result_day import (
    PARENTS,
    _add_tag as add_tag,
    _apply_npc_group_deltas as apply_npc_group_deltas,
    _bump as bump_stats,
    _bump_npcs as bump_npcs,
)


async def get_catalog(char: Character, section: str) -> dict:
    """Fetch Bazaar, Estate, or Leisure catalog with age/afford locks from selfy-engine."""
    res = await engine.resolve("economy.catalog", {
        "section": section,
        "age":     char.age,
        "cash":    char.cash,
    })
    if "error" in res:
        raise HTTPException(status_code=res.get("status", 400), detail=res["error"])

    payload: dict = {"cash": char.cash, "age": char.age, "groups": res["groups"]}
    if section == "estate":
        payload["investments"] = [
            {
                "id": str(i.id), "name": i.name, "type": i.type.value,
                "purchase_price": i.purchase_price, "current_value": i.current_value,
                "purchased_at_age": i.purchased_at_age,
            }
            for i in (char.investments or [])
        ]
        payload["debts"] = [
            {
                "id": str(d.id), "type": d.type.value, "principal": d.principal,
                "remaining_balance": d.remaining_balance, "interest_rate": d.interest_rate,
            }
            for d in (char.debts or [])
        ]
    return payload


async def _run_engine_tx(
    action: str,
    char: Character,
    extra: dict,
    session,
    log_memory,
) -> dict:
    """Delegate economy tx validation & math to selfy-engine, then persist DB changes."""
    res = await engine.resolve("economy.tx", {
        "action":    action,
        "age":       char.age,
        "cash":      char.cash,
        "has_debts": bool(char.debts),
        **extra,
    })
    if "error" in res:
        raise HTTPException(status_code=res.get("status", 400), detail=res["error"])

    char.cash += res.get("cash_delta", 0)
    bump_stats(char, res.get("stat_deltas", {}))
    apply_npc_group_deltas(char, res.get("npc_deltas", {}))
    for tag in res.get("tags_add", []):
        add_tag(char, tag)

    asset = res.get("new_asset")
    if asset and session is not None:
        session.add(Asset(
            character_id=char.id,
            type=AssetType(asset["type"]),
            name=asset["name"],
            current_value=asset["current_value"],
        ))

    inv = res.get("new_investment")
    if inv and session is not None:
        session.add(Investment(
            character_id=char.id,
            type=InvestmentType(inv["type"]),
            name=inv["name"],
            purchase_price=inv["purchase_price"],
            current_value=inv["current_value"],
            purchased_at_age=inv["purchased_at_age"],
        ))

    debt = res.get("new_debt")
    if debt and session is not None:
        session.add(Debt(
            character_id=char.id,
            type=DebtType(debt["type"]),
            principal=debt["principal"],
            remaining_balance=debt["remaining_balance"],
            interest_rate=debt["interest_rate"],
        ))

    log_memory(res["memory"])
    return {"title": res["title"], "body": res["body"], "icon": res["icon"]}


async def buy_bazaar_item(char: Character, item_id: str, payment: str, session, log_memory) -> dict:
    return await _run_engine_tx("buy_bazaar", char, {"item_id": item_id, "payment": payment}, session, log_memory)


async def buy_investment(char: Character, item_id: str, session, log_memory) -> dict:
    return await _run_engine_tx("buy_investment", char, {"item_id": item_id}, session, log_memory)


def sell_investment(char: Character, inv_id: uuid.UUID, session, log_memory) -> dict:
    inv = session.get(Investment, inv_id)
    if not inv or inv.character_id != char.id:
        raise HTTPException(status_code=404, detail="Investment not found.")
    proceeds = inv.current_value
    char.cash += proceeds
    name = inv.name
    if inv in (char.investments or []):
        char.investments.remove(inv)
    session.delete(inv)
    text = f"Cashed out {name} for ₹{proceeds:,}."
    log_memory(text)
    return {"title": "Sold Investment 💰", "body": text, "icon": "payments"}


async def buy_property(char: Character, item_id: str, session, log_memory) -> dict:
    return await _run_engine_tx("buy_property", char, {"item_id": item_id}, session, log_memory)


async def take_loan(char: Character, item_id: str, session, log_memory) -> dict:
    return await _run_engine_tx("take_loan", char, {"item_id": item_id}, session, log_memory)


def repay_debt(char: Character, debt_id: uuid.UUID, session, log_memory) -> dict:
    debt = session.get(Debt, debt_id)
    if not debt or debt.character_id != char.id:
        raise HTTPException(status_code=404, detail="Debt not found.")
    if char.cash <= 0:
        raise HTTPException(status_code=400, detail="You have no positive cash to repay debt.")

    pay = min(char.cash, debt.remaining_balance)
    char.cash -= pay
    debt.remaining_balance -= pay

    if debt.remaining_balance <= 0:
        if debt in (char.debts or []):
            char.debts.remove(debt)
        session.delete(debt)
        bump_stats(char, {"joy": 4})
        bump_npcs(char, PARENTS, {"respect": 4})
        text = f"Cleared debt in full with ₹{pay:,}! Instant relief. 🎉"
        title = "Debt Cleared 🎉"
    else:
        text = f"Paid ₹{pay:,} toward debt. Remaining balance: ₹{debt.remaining_balance:,}."
        title = "Partial Repayment 💳"

    log_memory(text)
    return {"title": title, "body": text, "icon": "credit_card"}


async def book_leisure(char: Character, item_id: str, log_memory) -> dict:
    return await _run_engine_tx("book_leisure", char, {"item_id": item_id}, None, log_memory)


async def process_yearly_economy(char: Character, session, log_memory) -> list[dict]:
    """Run annual economy tick via selfy-engine and apply DB mutations."""
    npcs = [n for n in (char.npcs or []) if n.alive]
    parents = [n for n in npcs if n.role in PARENTS]
    family = [n for n in npcs if n.role in (*PARENTS, NPCRole.AUNT, NPCRole.COUSIN)] or npcs

    inv_map = {str(i.id): i for i in (char.investments or [])}
    asset_map = {str(a.id): a for a in (char.assets or [])}
    debt_map = {str(d.id): d for d in (char.debts or [])}

    res = await engine.resolve("economy.yearly", {
        "age":                  char.age,
        "cash":                 char.cash,
        "salary":               char.salary,
        "grades":               char.grades,
        "discipline":           char.discipline,
        "tags":                 list(char.tags or []),
        "has_parents":          bool(parents),
        "parents_avg_bond":     (sum((p.affection + p.respect) / 2 for p in parents) / len(parents)) if parents else 0.0,
        "has_npcs":             bool(npcs),
        "family_avg_affection": (sum(n.affection for n in family) / len(family)) if family else 0.0,
        "mom_alive":            any(p.role == NPCRole.MOTHER for p in parents),
        "investments": [
            {"id": str(i.id), "name": i.name, "type": i.type.value, "current_value": i.current_value}
            for i in (char.investments or [])
        ],
        "assets": [
            {"id": str(a.id), "name": a.name, "type": a.type.value, "current_value": a.current_value}
            for a in (char.assets or [])
        ],
        "debts": [
            {"id": str(d.id), "remaining_balance": d.remaining_balance, "interest_rate": d.interest_rate}
            for d in (char.debts or [])
        ],
    })

    char.cash += res.get("cash_delta", 0)
    bump_stats(char, res.get("stat_deltas", {}))
    apply_npc_group_deltas(char, res.get("npc_deltas", {}))
    for tag in res.get("tags_add", []):
        add_tag(char, tag)

    for u in res.get("updated_investments", []):
        inv = inv_map.get(u["id"])
        if inv:
            inv.current_value = u["current_value"]
    for del_id in res.get("deleted_investment_ids", []):
        inv = inv_map.get(del_id)
        if inv:
            if inv in (char.investments or []):
                char.investments.remove(inv)
            session.delete(inv)

    for u in res.get("updated_assets", []):
        asset = asset_map.get(u["id"])
        if asset:
            asset.current_value = u["current_value"]

    for u in res.get("updated_debts", []):
        debt = debt_map.get(u["id"])
        if debt:
            debt.remaining_balance = u["remaining_balance"]
    for del_id in res.get("deleted_debt_ids", []):
        debt = debt_map.get(del_id)
        if debt:
            if debt in (char.debts or []):
                char.debts.remove(debt)
            session.delete(debt)

    for mem in res.get("memories", []):
        log_memory(mem)

    return res.get("scenarios", [])
