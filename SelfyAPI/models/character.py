import uuid
from enum import Enum
from typing import TYPE_CHECKING, Any, List

import sqlalchemy as sa
from sqlmodel import JSON, Column, Field, Relationship, SQLModel

if TYPE_CHECKING:
    from .finances import Asset, Debt, Investment
    from .npc import NPC
    from .event import LifeEvent
    from .skill import CharacterSkill


class MaritalStatus(str, Enum):
    SINGLE = "Single"
    RELATIONSHIP = "In a Relationship"
    MARRIED = "Married"
    DIVORCED = "Divorced"
    WIDOWED = "Widowed"


class Gender(str, Enum):
    MALE = "Male"
    FEMALE = "Female"

class Stage(str, Enum):
    BABY = "Baby"
    TODDLER = "Toddler"
    PRE_SCHOOL = "Pre-School"
    SCHOOL = "School"
    INTERMEDIATE = "Intermediate"
    EXAM_PREP = "Exam-Prep"
    UNIVERSITY = "University"
    ADULT = "Adult"
    ELDER = "Elder"

class CharacterCreate(SQLModel):
    user_id: uuid.UUID | None = None
    first_name: str
    last_name: str
    country: str
    state: str
    gender: Gender

# All int stats that must stay within [0, 100]
STAT_FIELDS = {
    "body", "mind", "joy", "appeal", "savvy",
    "fertility", "immunity",
    "discipline", "sociability", "karma",
    "grades",
}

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
    alive: bool = Field(default=True)
    cash: int = Field(default=0, nullable=False)

    investments: list["Investment"] = Relationship(
        back_populates="character",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"},
    )
    assets: list["Asset"] = Relationship(
        back_populates="character",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"},
    )
    debts: list["Debt"] = Relationship(
        back_populates="character",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"},
    )

    body: int = Field(default=65)
    mind: int = Field(default=35)
    joy: int = Field(default=40)
    appeal: int = Field(default=75)
    savvy: int = Field(default=25)

    marital_status: MaritalStatus = Field(
        default=MaritalStatus.SINGLE,
        sa_column=Column(
            sa.Enum(MaritalStatus, values_callable=lambda x: [e.value for e in x]),
            nullable=False,
        ),
    )
    fertility: int = Field(default=80)
    immunity: int = Field(default=70)

    discipline: int = Field(default=50)
    sociability: int = Field(default=45)
    karma: int = Field(default=85)

    npcs: list["NPC"] = Relationship(
        back_populates="character",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"},
    )

    events: list["LifeEvent"] = Relationship(
        sa_relationship_kwargs={"cascade": "all, delete-orphan"},
    )
    skills: list["CharacterSkill"] = Relationship(
        back_populates="character",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"},
    )

    grades: int = Field(default=50)
    university_tier: str | None = Field(default=None)
    job_title: str | None = Field(default=None)
    salary: int = Field(default=0)

    avatar_url: str | None = Field(default=None)

    tags: List[str] = Field(default=[], sa_column=Column(JSON))
    game_state: dict[str, Any] = Field(default_factory=dict, sa_column=Column(JSON))

    class Config:
        from_attributes = True

    def __setattr__(self, name: str, value: Any) -> None:
        if name in STAT_FIELDS and isinstance(value, int):
            value = max(0, min(100, value))
        super().__setattr__(name, value)

class ActionRequest(SQLModel):
    action: str
    npc_id: uuid.UUID
