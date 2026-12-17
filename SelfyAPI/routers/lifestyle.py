"""Lifestyle & Economy router — Bazaar, Estate & Leisure via selfy_engine."""

from __future__ import annotations

import uuid
from typing import Literal

from fastapi import BackgroundTasks, HTTPException
from pydantic import BaseModel
import selfy_engine

from SelfyAPI.dependencies import AliveOwnedCharDep, OwnedCharDep, RedisDep, SessionDep
from SelfyAPI.routers.actions import make_action_router
from SelfyAPI.services.engine_bridge import apply_outcome, build_context

router = make_action_router("lifestyle", "lifestyle")


class ItemPayload(BaseModel):
    item_id: str


class BazaarBuyPayload(BaseModel):
    item_id: str
    payment: Literal["cash", "emi"] = "cash"


@router.get("/{char_id}/catalog")
async def catalog(section: str, char: OwnedCharDep, session: SessionDep):
    try:
        return selfy_engine.get_economy_catalog(build_context(char, session), section)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/{char_id}/bazaar/buy")
async def bazaar_buy(
    body: BazaarBuyPayload,
    char: AliveOwnedCharDep,
    session: SessionDep,
    redis: RedisDep,
    bg_tasks: BackgroundTasks,
):
    outcome = selfy_engine.resolve_economy_tx(build_context(char, session), "buy_bazaar", body.item_id, body.payment)
    return await apply_outcome(outcome, char, session, redis, bg_tasks)


@router.post("/{char_id}/estate/invest")
async def estate_invest(
    body: ItemPayload,
    char: AliveOwnedCharDep,
    session: SessionDep,
    redis: RedisDep,
    bg_tasks: BackgroundTasks,
):
    outcome = selfy_engine.resolve_economy_tx(build_context(char, session), "buy_investment", body.item_id)
    return await apply_outcome(outcome, char, session, redis, bg_tasks)


@router.post("/{char_id}/estate/sell/{investment_id}")
async def estate_sell(
    investment_id: uuid.UUID,
    char: AliveOwnedCharDep,
    session: SessionDep,
    redis: RedisDep,
    bg_tasks: BackgroundTasks,
):
    outcome = selfy_engine.sell_investment(build_context(char, session), str(investment_id))
    return await apply_outcome(outcome, char, session, redis, bg_tasks)


@router.post("/{char_id}/estate/buy-property")
async def estate_buy_property(
    body: ItemPayload,
    char: AliveOwnedCharDep,
    session: SessionDep,
    redis: RedisDep,
    bg_tasks: BackgroundTasks,
):
    outcome = selfy_engine.resolve_economy_tx(build_context(char, session), "buy_property", body.item_id)
    return await apply_outcome(outcome, char, session, redis, bg_tasks)


@router.post("/{char_id}/estate/loan")
async def estate_loan(
    body: ItemPayload,
    char: AliveOwnedCharDep,
    session: SessionDep,
    redis: RedisDep,
    bg_tasks: BackgroundTasks,
):
    outcome = selfy_engine.resolve_economy_tx(build_context(char, session), "take_loan", body.item_id)
    return await apply_outcome(outcome, char, session, redis, bg_tasks)


@router.post("/{char_id}/estate/repay/{debt_id}")
async def estate_repay(
    debt_id: uuid.UUID,
    char: AliveOwnedCharDep,
    session: SessionDep,
    redis: RedisDep,
    bg_tasks: BackgroundTasks,
):
    outcome = selfy_engine.repay_debt(build_context(char, session), str(debt_id))
    return await apply_outcome(outcome, char, session, redis, bg_tasks)


@router.post("/{char_id}/leisure/book")
async def leisure_book(
    body: ItemPayload,
    char: AliveOwnedCharDep,
    session: SessionDep,
    redis: RedisDep,
    bg_tasks: BackgroundTasks,
):
    outcome = selfy_engine.resolve_economy_tx(build_context(char, session), "book_leisure", body.item_id)
    return await apply_outcome(outcome, char, session, redis, bg_tasks)
