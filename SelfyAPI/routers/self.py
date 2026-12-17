"""Self router — Skills catalog, enrollment, training & dropping via selfy_engine."""

from fastapi import APIRouter, BackgroundTasks
from pydantic import BaseModel
import selfy_engine

from SelfyAPI.dependencies import AliveOwnedCharDep, OwnedCharDep, RedisDep, SessionDep
from SelfyAPI.services.engine_bridge import apply_outcome, build_context

router = APIRouter(prefix="/self")


class SkillActionBody(BaseModel):
    category_id: str
    option_id: str


@router.get("/{char_id}/skills")
async def get_skills(char: OwnedCharDep, session: SessionDep):
    return selfy_engine.get_skills_catalog(build_context(char, session))


@router.post("/{char_id}/skills/enroll")
async def enroll_skill(
    body: SkillActionBody,
    char: AliveOwnedCharDep,
    session: SessionDep,
    redis: RedisDep,
    bg_tasks: BackgroundTasks,
):
    outcome = selfy_engine.enroll_skill(build_context(char, session), body.category_id, body.option_id)
    return await apply_outcome(outcome, char, session, redis, bg_tasks)


@router.post("/{char_id}/skills/effort")
async def skill_effort(
    body: SkillActionBody,
    char: AliveOwnedCharDep,
    session: SessionDep,
    redis: RedisDep,
    bg_tasks: BackgroundTasks,
):
    outcome = selfy_engine.train_skill(build_context(char, session), body.category_id, body.option_id)
    return await apply_outcome(outcome, char, session, redis, bg_tasks)


@router.post("/{char_id}/skills/drop")
async def drop_skill(
    body: SkillActionBody,
    char: AliveOwnedCharDep,
    session: SessionDep,
    redis: RedisDep,
    bg_tasks: BackgroundTasks,
):
    outcome = selfy_engine.drop_skill(build_context(char, session), body.category_id, body.option_id)
    return await apply_outcome(outcome, char, session, redis, bg_tasks)
