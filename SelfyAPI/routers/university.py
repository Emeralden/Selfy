"""University router — CGPA, attendance & locked college standing via selfy_engine."""

import selfy_engine

from SelfyAPI.dependencies import OwnedCharDep, SessionDep
from SelfyAPI.models.character import Stage
from SelfyAPI.routers.actions import make_action_router
from SelfyAPI.services.engine_bridge import build_context

router = make_action_router("university", "university")


@router.get("/{char_id}/standing")
async def get_standing(char: OwnedCharDep, session: SessionDep):
    res = selfy_engine.get_university_standing(build_context(char, session))
    if res.get("tier_was_computed") and char.stage == Stage.UNIVERSITY:
        char.university_tier = res["tier"]
        session.add(char)
        session.commit()
    return {
        "cgpa": res["cgpa"],
        "label": res["label"],
        "level": res["level"],
        "college": res["college"],
        "tier": res["tier"],
        "attendance": res["attendance"],
    }
