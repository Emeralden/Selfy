"""Slim v3 Character ORM model: 13 indexed header columns + single non-null WorldState JSONB."""

from typing import TYPE_CHECKING, Any
import uuid

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
from sqlmodel import Column, Field, Relationship, SQLModel

from .enums import Gender, MaritalStatus, Stage

if TYPE_CHECKING:
    from .event import LifeEvent


class CharacterCreate(SQLModel):
    user_id: uuid.UUID | None = None
    first_name: str
    last_name: str
    country: str
    state: str
    gender: Gender


class Character(SQLModel, table=True):
    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    user_id: uuid.UUID = Field(foreign_key="user.id", index=True)

    first_name: str
    last_name: str
    gender: Gender
    country: str
    state: str
    age: int = Field(default=0)
    stage: Stage = Field(
        default=Stage.BABY,
        sa_column=Column(
            sa.Enum(Stage, values_callable=lambda x: [e.value for e in x]),
            nullable=False,
        ),
    )
    alive: bool = Field(default=True, index=True)
    cash: int = Field(default=0, sa_type=sa.BigInteger, nullable=False)
    job_title: str | None = Field(default=None)
    avatar_url: str | None = Field(default=None)

    # Authoritative v3 single-document state (non-null post-soak).
    world_state: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(sa.JSON().with_variant(postgresql.JSONB, "postgresql"), nullable=False),
    )

    events: list["LifeEvent"] = Relationship(
        sa_relationship_kwargs={"cascade": "all, delete-orphan"},
    )

    class Config:
        from_attributes = True


__all__ = ["Character", "CharacterCreate", "Gender", "MaritalStatus", "Stage"]
