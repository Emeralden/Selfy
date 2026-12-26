"""Lifestyle & Economy router — Bazaar via selfy_engine."""

from __future__ import annotations

from typing import Literal

from fastapi import BackgroundTasks, HTTPException
from pydantic import BaseModel
import selfy_engine

from SelfyAPI.dependencies import FreeOwnedCharDep, OwnedCharDep, SessionDep
from SelfyAPI.routers.actions import make_action_router
from SelfyAPI.services.engine_bridge import (
    apply_outcome,
    build_context,
    is_precondition_rejection,
    is_within_rate_limit,
    record_rate_limit,
)

router = make_action_router("lifestyle", "lifestyle")


class BazaarBuyPayload(BaseModel):
    item_id: str
    payment: Literal["cash", "emi"] = "cash"


@router.get("/{char_id}/catalog")
def catalog(section: str, char: OwnedCharDep, session: SessionDep):
    try:
        return selfy_engine.get_economy_catalog(build_context(char, session), section)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/{char_id}/bazaar/buy")
async def bazaar_buy(
    body: BazaarBuyPayload,
    char: FreeOwnedCharDep,
    session: SessionDep,
    bg_tasks: BackgroundTasks,
):
    rate_key = "lifestyle:bazaar_buy"
    if not is_within_rate_limit(char, rate_key, 5):
        raise HTTPException(status_code=429, detail="Yearly shopping limit reached (5/yr) — try again next year!")
    outcome = selfy_engine.resolve_economy_tx(build_context(char, session), "buy_bazaar", body.item_id, body.payment)
    if not outcome.error and not is_precondition_rejection(outcome):
        record_rate_limit(char, rate_key)
    return await apply_outcome(outcome, char, session, bg_tasks)
