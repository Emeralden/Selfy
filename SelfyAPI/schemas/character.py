from typing import Any
import uuid

from pydantic import ConfigDict
from sqlmodel import SQLModel

from SelfyAPI.models.enums import AssetType, DebtType, Gender, InvestmentType, MaritalStatus, Stage


class InvestmentRead(SQLModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    character_id: uuid.UUID
    type: InvestmentType
    name: str
    purchase_price: int
    current_value: int
    purchased_at_age: int


class AssetRead(SQLModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    character_id: uuid.UUID
    type: AssetType
    name: str
    current_value: int


class DebtRead(SQLModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    character_id: uuid.UUID
    type: DebtType
    principal: int
    remaining_balance: int
    interest_rate: float
    linked_asset_id: str | None = None


class EnterpriseRead(SQLModel):
    id: str
    name: str
    emoji: str
    meta: str
    liquidation_value: int
    can_close: bool
    close_label: str


class PetRead(SQLModel):
    id: str
    name: str
    breed: str = "Pet"
    emoji: str = "🐾"
    age: int = 0
    health: int = 100
    craziness: int = 35


class CharacterSummary(SQLModel):
    """Lightweight 12-field header row for /saved (never deserializes WorldState JSONB)."""
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    first_name: str
    last_name: str
    gender: Gender
    country: str
    state: str
    age: int
    stage: Stage
    alive: bool
    cash: int
    job_title: str | None = None
    avatar_url: str | None = None


class CharacterRead(SQLModel):
    """Full character response projected from authoritative v3 WorldState JSONB."""
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    first_name: str
    last_name: str
    gender: Gender
    country: str
    state: str
    age: int
    stage: Stage
    alive: bool
    cash: int

    body: int
    mind: int
    joy: int
    appeal: int
    savvy: int
    marital_status: MaritalStatus
    fertility: int
    immunity: int
    discipline: int
    sociability: int
    karma: int
    grades: int
    university_tier: str | None = None
    job_title: str | None = None
    salary: int = 0
    avatar_url: str | None = None
    tags: list[str] = []
    game_state: dict[str, Any] = {}

    investments: list[InvestmentRead] = []
    assets: list[AssetRead] = []
    debts: list[DebtRead] = []
    pets: list[PetRead] = []
    capabilities: dict[str, Any] = {}
    enterprises: list[EnterpriseRead] = []
