from typing import Any
import uuid

from pydantic import ConfigDict
from sqlmodel import SQLModel

from SelfyAPI.models.character import Gender, MaritalStatus, Stage
from SelfyAPI.models.finances import AssetType, DebtType, InvestmentType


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


class CharacterRead(SQLModel):
    """Character response shape including live financial holdings."""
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
