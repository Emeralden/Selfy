import inspect
import uuid
from typing import Literal

from fastapi import BackgroundTasks, HTTPException
from pydantic import BaseModel

from SelfyAPI.dependencies import SessionDep
from SelfyAPI.models.event import LifeEvent
from SelfyAPI.routers.actions import make_action_router
from SelfyAPI.routers.utils import get_char_or_404
from SelfyAPI.services.director import embed_and_save
from SelfyAPI.services.economy import (
    book_leisure,
    buy_bazaar_item,
    buy_investment,
    buy_property,
    get_catalog,
    repay_debt,
    sell_investment,
    take_loan,
)

router = make_action_router("lifestyle", "lifestyle")


class ItemPayload(BaseModel):
    item_id: str


class BazaarBuyPayload(BaseModel):
    item_id: str
    payment: Literal["cash", "emi"] = "cash"


async def _run_tx(char_id: uuid.UUID, session: SessionDep, bg_tasks: BackgroundTasks, fn):
    """Fetch alive char, run economy mutation, log LifeEvent + embed, and commit."""
    char = get_char_or_404(session, char_id)
    if not char.alive:
        raise HTTPException(status_code=400, detail="Character is dead.")

    events: list[LifeEvent] = []

    def log_memory(text: str):
        evt = LifeEvent(char_id=char.id, age=char.age, text=text)
        session.add(evt)
        events.append(evt)

    result = fn(char, log_memory)
    if inspect.isawaitable(result):
        result = await result
    session.add(char)
    session.commit()
    for evt in events:
        bg_tasks.add_task(embed_and_save, evt.id)
    return result


@router.get("/{char_id}/catalog")
async def catalog(char_id: uuid.UUID, section: str, session: SessionDep):
    """Return Bazaar, Estate, or Leisure catalog with live afford/age locks."""
    char = get_char_or_404(session, char_id)
    _ = (char.investments, char.assets, char.debts)
    return await get_catalog(char, section)


@router.post("/{char_id}/bazaar/buy")
async def bazaar_buy(char_id: uuid.UUID, body: BazaarBuyPayload, session: SessionDep, bg_tasks: BackgroundTasks):
    return await _run_tx(
        char_id, session, bg_tasks,
        lambda c, lm: buy_bazaar_item(c, body.item_id, body.payment, session, lm),
    )


@router.post("/{char_id}/estate/invest")
async def estate_invest(char_id: uuid.UUID, body: ItemPayload, session: SessionDep, bg_tasks: BackgroundTasks):
    return await _run_tx(
        char_id, session, bg_tasks,
        lambda c, lm: buy_investment(c, body.item_id, session, lm),
    )


@router.post("/{char_id}/estate/sell/{investment_id}")
async def estate_sell(char_id: uuid.UUID, investment_id: uuid.UUID, session: SessionDep, bg_tasks: BackgroundTasks):
    return await _run_tx(
        char_id, session, bg_tasks,
        lambda c, lm: sell_investment(c, investment_id, session, lm),
    )


@router.post("/{char_id}/estate/buy-property")
async def estate_buy_property(char_id: uuid.UUID, body: ItemPayload, session: SessionDep, bg_tasks: BackgroundTasks):
    return await _run_tx(
        char_id, session, bg_tasks,
        lambda c, lm: buy_property(c, body.item_id, session, lm),
    )


@router.post("/{char_id}/estate/loan")
async def estate_loan(char_id: uuid.UUID, body: ItemPayload, session: SessionDep, bg_tasks: BackgroundTasks):
    return await _run_tx(
        char_id, session, bg_tasks,
        lambda c, lm: take_loan(c, body.item_id, session, lm),
    )


@router.post("/{char_id}/estate/repay/{debt_id}")
async def estate_repay(char_id: uuid.UUID, debt_id: uuid.UUID, session: SessionDep, bg_tasks: BackgroundTasks):
    return await _run_tx(
        char_id, session, bg_tasks,
        lambda c, lm: repay_debt(c, debt_id, session, lm),
    )


@router.post("/{char_id}/leisure/book")
async def leisure_book(char_id: uuid.UUID, body: ItemPayload, session: SessionDep, bg_tasks: BackgroundTasks):
    return await _run_tx(
        char_id, session, bg_tasks,
        lambda c, lm: book_leisure(c, body.item_id, lm),
    )
