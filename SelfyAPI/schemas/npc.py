"""Public read schema for NPC records stored inside WorldState JSONB."""

from pydantic import BaseModel

from SelfyAPI.models.enums import Gender, NPCRole


class NpcRead(BaseModel):
    id: str
    char_id: str
    first_name: str
    last_name: str
    age: int
    gender: Gender
    role: NPCRole
    alive: bool
    temperament: int
    resentment: int
    affection: int
    trust: int
    respect: int
    is_significant: bool
    tags: list[str] = []
    avatar_url: str | None = None
