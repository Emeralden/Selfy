"""Pre-school router — uses action factory + reads yearly star counter from WorldState."""

from SelfyAPI.dependencies import OwnedCharDep, SessionDep
from SelfyAPI.routers.actions import make_action_router
from SelfyAPI.services.engine_bridge import load_world_state

router = make_action_router("pre-school", "preschool")


@router.get("/{char_id}/stars")
async def get_stars(char: OwnedCharDep, session: SessionDep):
    ws = load_world_state(char, session)
    stars = int(ws.yearly_counters.get("preschool_stars", 0))
    return {"stars": min(5, max(0, stars))}
