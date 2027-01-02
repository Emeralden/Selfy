from fastapi import APIRouter, BackgroundTasks
from selfy_engine.domain.catalog_economy import repay_debt, sell_asset, sell_investment

from SelfyAPI.dependencies import SessionDep, UnblockedFreeOwnedCharDep
from SelfyAPI.services.engine_bridge import build_context, commit_engine_result

router = APIRouter(prefix="/finance", tags=["finance"])


@router.post("/{char_id}/debts/{debt_id}/repay")
async def repay_character_debt(
    debt_id: str,
    char: UnblockedFreeOwnedCharDep,
    session: SessionDep,
    bg_tasks: BackgroundTasks,
):
    result = repay_debt(build_context(char, session), debt_id)
    return await commit_engine_result(result, char, session, bg_tasks)


@router.post("/{char_id}/assets/{asset_id}/sell")
async def sell_character_asset(
    asset_id: str,
    char: UnblockedFreeOwnedCharDep,
    session: SessionDep,
    bg_tasks: BackgroundTasks,
):
    result = sell_asset(build_context(char, session), asset_id)
    return await commit_engine_result(result, char, session, bg_tasks)


@router.post("/{char_id}/investments/{investment_id}/sell")
async def sell_character_investment(
    investment_id: str,
    char: UnblockedFreeOwnedCharDep,
    session: SessionDep,
    bg_tasks: BackgroundTasks,
):
    result = sell_investment(build_context(char, session), investment_id)
    return await commit_engine_result(result, char, session, bg_tasks)
