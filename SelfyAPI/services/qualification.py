"""Qualification helpers — queries DB romantic state and delegates rank/tier math to selfy-engine."""

from sqlmodel import select

from SelfyAPI.models.character import Character, MaritalStatus
from SelfyAPI.models.npc import NPC, NPCRole
from SelfyAPI.services.engine import client as engine

ROMANTIC_NPC_ROLES = (NPCRole.BOYFRIEND, NPCRole.GIRLFRIEND, NPCRole.SPOUSE, NPCRole.EX)


def has_romantic_history(char: Character, session) -> bool:
    """Return True if the character is currently or has ever been in a romantic relationship."""
    if char.marital_status != MaritalStatus.SINGLE:
        return True
    return (
        session.exec(
            select(NPC.id).where(
                NPC.char_id == char.id,
                NPC.role.in_(ROMANTIC_NPC_ROLES),
            )
        ).first()
        is not None
    )


async def compute_character_tier(char: Character, session) -> tuple[int, str]:
    """Compute AIR rank and college tier via selfy-engine."""
    res = await engine.resolve("academics.rank", {
        "grades":      char.grades or 50,
        "discipline":  char.discipline or 50,
        "karma":       char.karma or 50,
        "had_romance": has_romantic_history(char, session),
    })
    return res["rank"], res["tier"]
