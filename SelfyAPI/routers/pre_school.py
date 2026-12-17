"""Pre-school router — uses action factory + reads yearly star counter from game_state."""

from SelfyAPI.dependencies import OwnedCharDep
from SelfyAPI.routers.actions import make_action_router

router = make_action_router("pre-school", "preschool")


@router.get("/{char_id}/stars")
async def get_stars(char: OwnedCharDep):
    stars = int((char.game_state or {}).get("yearly_counters", {}).get("preschool_stars", 0))
    return {"stars": min(5, max(0, stars))}
