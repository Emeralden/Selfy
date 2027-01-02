"""Lifestyle & Economy router — Bazaar via selfy_engine (rate limits enforced in-engine)."""

from __future__ import annotations

from typing import Literal

from fastapi import BackgroundTasks, HTTPException
from pydantic import BaseModel
import selfy_engine

from SelfyAPI.dependencies import OwnedCharDep, SessionDep, UnblockedFreeOwnedCharDep
from SelfyAPI.routers.actions import make_action_router
from SelfyAPI.services.engine_bridge import build_context, commit_engine_result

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
    char: UnblockedFreeOwnedCharDep,
    session: SessionDep,
    bg_tasks: BackgroundTasks,
):
    result = selfy_engine.resolve_economy_tx(build_context(char, session), "buy_bazaar", body.item_id, body.payment)
    return await commit_engine_result(result, char, session, bg_tasks)
