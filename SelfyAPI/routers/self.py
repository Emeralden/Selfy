"""Self router — Skills catalog, enrollment, training & dropping via selfy_engine."""

from fastapi import APIRouter, BackgroundTasks
from pydantic import BaseModel
import selfy_engine

from SelfyAPI.dependencies import OwnedCharDep, SessionDep, UnblockedFreeOwnedCharDep
from SelfyAPI.services.engine_bridge import build_context, commit_engine_result

router = APIRouter(prefix="/self")


class SkillActionBody(BaseModel):
    category_id: str
    option_id: str


@router.get("/{char_id}/skills")
def get_skills(char: OwnedCharDep, session: SessionDep):
    return selfy_engine.get_skills_catalog(build_context(char, session))


@router.post("/{char_id}/skills/enroll")
async def enroll_skill(
    body: SkillActionBody,
    char: UnblockedFreeOwnedCharDep,
    session: SessionDep,
    bg_tasks: BackgroundTasks,
):
    result = selfy_engine.enroll_skill(build_context(char, session), body.category_id, body.option_id)
    return await commit_engine_result(result, char, session, bg_tasks)


@router.post("/{char_id}/skills/effort")
async def skill_effort(
    body: SkillActionBody,
    char: UnblockedFreeOwnedCharDep,
    session: SessionDep,
    bg_tasks: BackgroundTasks,
):
    result = selfy_engine.train_skill(build_context(char, session), body.category_id, body.option_id)
    return await commit_engine_result(result, char, session, bg_tasks)


@router.post("/{char_id}/skills/drop")
async def drop_skill(
    body: SkillActionBody,
    char: UnblockedFreeOwnedCharDep,
    session: SessionDep,
    bg_tasks: BackgroundTasks,
):
    result = selfy_engine.drop_skill(build_context(char, session), body.category_id, body.option_id)
    return await commit_engine_result(result, char, session, bg_tasks)
