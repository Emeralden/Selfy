import uuid
from typing import TYPE_CHECKING

from sqlmodel import Field, Relationship, SQLModel

if TYPE_CHECKING:
    from SelfyAPI.models.character import Character


class CharacterSkill(SQLModel, table=True):
    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    character_id: uuid.UUID = Field(foreign_key="character.id", index=True)
    category_id: str
    option_id: str
    level: int = Field(default=0)

    character: "Character" = Relationship(back_populates="skills")
