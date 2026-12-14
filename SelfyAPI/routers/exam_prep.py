import uuid

from fastapi import BackgroundTasks, HTTPException

from SelfyAPI.constants import DROP_YEAR_TAG, RESULT_PENDING_TAG
from SelfyAPI.dependencies import SessionDep
from SelfyAPI.models.event import LifeEvent
from SelfyAPI.routers.actions import make_action_router
from SelfyAPI.routers.utils import get_char_or_404
from SelfyAPI.services.director import embed_and_save
from SelfyAPI.services.engine import client as engine
from SelfyAPI.services.qualification import has_romantic_history
from SelfyAPI.services.result_day import decide_result

router = make_action_router("exam-prep", "exam")


@router.get("/{char_id}/rank")
async def get_rank(char_id: uuid.UUID, session: SessionDep):
    """Return AIR projection + stress data computed by selfy-engine."""
    char = get_char_or_404(session, char_id)
    tags = char.tags or []
    return await engine.resolve("academics.rank", {
        "grades":          char.grades or 50,
        "discipline":      char.discipline or 50,
        "karma":           char.karma or 50,
        "had_romance":     has_romantic_history(char, session),
        "university_tier": char.university_tier,
        "result_pending":  RESULT_PENDING_TAG in tags,
        "drop_year_used":  DROP_YEAR_TAG in tags,
    })


@router.post("/{char_id}/result-choice")
async def result_choice(char_id: uuid.UUID, choice: str, session: SessionDep, bg_tasks: BackgroundTasks):
    """Result Day decision for a Mid/Low seat: choice = 'accept' | 'drop'."""
    char = get_char_or_404(session, char_id)
    if choice not in ("accept", "drop"):
        raise HTTPException(status_code=400, detail="choice must be 'accept' or 'drop'.")
    if RESULT_PENDING_TAG not in (char.tags or []):
        raise HTTPException(status_code=400, detail="No Result Day decision pending.")

    def log_memory(text: str):
        evt = LifeEvent(char_id=char.id, age=char.age, text=text)
        session.add(evt)
        bg_tasks.add_task(embed_and_save, evt.id)

    result = await decide_result(char, session, choice, log_memory)
    session.add(char)
    session.commit()
    return result
