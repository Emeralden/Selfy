import uuid

from SelfyAPI.dependencies import SessionDep
from SelfyAPI.models.character import Stage
from SelfyAPI.routers.actions import make_action_router
from SelfyAPI.routers.utils import get_char_or_404
from SelfyAPI.services.engine import client as engine
from SelfyAPI.services.qualification import has_romantic_history

router = make_action_router("university", "university")


@router.get("/{char_id}/standing")
async def get_standing(char_id: uuid.UUID, session: SessionDep):
    """Return CGPA + locked college standing computed by selfy-engine."""
    char = get_char_or_404(session, char_id)
    res = await engine.resolve("academics.standing", {
        "grades":          char.grades or 50,
        "discipline":      char.discipline or 50,
        "karma":           char.karma or 50,
        "had_romance":     has_romantic_history(char, session),
        "university_tier": char.university_tier,
    })

    if res.get("tier_was_computed") and char.stage == Stage.UNIVERSITY:
        char.university_tier = res["tier"]
        session.add(char)
        session.commit()

    return {
        "cgpa":    res["cgpa"],
        "label":   res["label"],
        "level":   res["level"],
        "college": res["college"],
        "tier":    res["tier"],
    }
