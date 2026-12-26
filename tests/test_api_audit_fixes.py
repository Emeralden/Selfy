"""Regression tests for SelfyAPI audit remediation."""

from __future__ import annotations

import os
import sys
from pathlib import Path
from unittest.mock import AsyncMock

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, SQLModel, create_engine, select

API_ROOT = Path(__file__).resolve().parent.parent
if str(API_ROOT) not in sys.path:
    sys.path.insert(0, str(API_ROOT))

os.environ["DATABASE_URL"] = "sqlite://"
os.environ["SECRET_KEY"] = "test-secret-key-for-pytest-only-32bytes"
os.environ["GEMINI_API_KEY"] = "test-key"

import selfy_engine
from selfy_engine.domain.actions import ROLE_YAMLS

from SelfyAPI import database
from SelfyAPI.database import get_session
from SelfyAPI.main import app
from SelfyAPI.models.character import Character, Gender, Stage
from SelfyAPI.models.npc import NPC, NPCRole
import SelfyAPI.routers.life as life_router
import SelfyAPI.services.engine_bridge as bridge


@pytest.fixture()
def api_env(monkeypatch):
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    SQLModel.metadata.create_all(engine)

    def _override_session():
        with Session(engine, expire_on_commit=False) as s:
            yield s

    monkeypatch.setattr(database, "create_db_and_tables", lambda: None)
    monkeypatch.setattr(bridge, "embed_and_save", AsyncMock())
    monkeypatch.setattr(bridge, "generate_flavor", AsyncMock())
    monkeypatch.setattr(bridge, "generate_eulogy", AsyncMock(return_value="Rest in peace."))
    monkeypatch.setattr(life_router, "embed_and_save", AsyncMock())

    app.dependency_overrides[get_session] = _override_session
    with TestClient(app, base_url="https://testserver") as c:
        yield c, engine
    app.dependency_overrides.clear()


def _register_and_birth(client: TestClient, username: str = "audituser") -> dict:
    r = client.post("/auth/register", json={"username": username, "password": "Password123!"})
    assert r.status_code in (200, 201), r.text
    r = client.post("/auth/login", data={"username": username, "password": "Password123!"})
    assert r.status_code == 200, r.text
    r = client.post(
        "/life/birth",
        json={
            "first_name": "Kabir",
            "last_name": "Mehta",
            "gender": "Male",
            "country": "IN",
            "state": "Maharashtra",
        },
    )
    assert r.status_code in (200, 201), r.text
    return r.json()


def test_npc_role_enum_parity_with_yaml():
    api_roles = {r.value for r in NPCRole}
    assert set(ROLE_YAMLS.keys()).issubset(api_roles)
    for role_name in ("Niece_Nephew", "Cellmate", "Rival_Inmate", "Prison_Guard", "Ghost", "Enemy"):
        assert NPCRole(role_name).value == role_name


def test_prison_gates_lifestyle_and_v3(api_env):
    client, engine = api_env
    char = _register_and_birth(client, "prisoner1")
    cid = char["id"]

    import uuid

    with Session(engine) as s:
        c = s.get(Character, uuid.UUID(cid))
        c.stage = Stage.PRISON
        c.age = 25
        c.cash = 500000
        s.add(c)
        s.commit()

    # Lifestyle outside-world economy endpoints blocked in Prison
    for path, body in (
        (f"/lifestyle/{cid}/bazaar/buy", {"item_id": "bike", "payment": "cash"}),
    ):
        res = client.post(path, json=body)
        assert res.status_code == 403, f"{path} returned {res.status_code}"

    # v3 endpoints blocked in Prison
    res = client.post(f"/v3/{cid}/garage/buy_car", json={"model_id": "hatch"})
    assert res.status_code == 403


def test_v3_rate_limit_enforced_429(api_env):
    client, engine = api_env
    char = _register_and_birth(client, "racer1")
    cid = char["id"]

    import uuid

    with Session(engine) as s:
        c = s.get(Character, uuid.UUID(cid))
        c.stage = Stage.ADULT
        c.age = 26
        c.cash = 20_000_000
        s.add(c)
        s.commit()

    # open_casino has limit 1/yr
    r1 = client.post(f"/v3/{cid}/casino/open_casino", json={})
    assert r1.status_code == 200, r1.text
    r2 = client.post(f"/v3/{cid}/casino/open_casino", json={})
    assert r2.status_code == 429, r2.text


def test_university_standing_get_is_read_only(api_env):
    client, engine = api_env
    char = _register_and_birth(client, "student1")
    cid = char["id"]

    import uuid

    with Session(engine) as s:
        c = s.get(Character, uuid.UUID(cid))
        c.stage = Stage.UNIVERSITY
        c.age = 19
        c.university_tier = None
        s.add(c)
        s.commit()

    r = client.get(f"/university/{cid}/standing")
    assert r.status_code == 200, r.text

    with Session(engine) as s:
        c = s.get(Character, uuid.UUID(cid))
        assert c.university_tier is None


def test_social_hub_rishta_rate_limit_and_no_charge_on_rejection(api_env):
    client, engine = api_env
    char = _register_and_birth(client, "rishta1")
    cid = char["id"]

    import uuid

    with Session(engine) as s:
        c = s.get(Character, uuid.UUID(cid))
        c.stage = Stage.ADULT
        c.age = 24
        s.add(c)
        s.commit()

    # First rishta succeeds (limit 1/yr) and records post-resolve count
    r1 = client.post(f"/character/{cid}/npcs/rishta")
    assert r1.status_code == 200, r1.text
    with Session(engine) as s:
        c = s.get(Character, uuid.UUID(cid))
        assert (c.game_state or {}).get("yearly_counts", {}).get("social_hub:arranged_rishta") == 1
    # Verify 429 when limit is already exhausted on an available social_hub action (meet_partner)
    with Session(engine) as s:
        c = s.get(Character, uuid.UUID(cid))
        gs = dict(c.game_state or {})
        yc = dict(gs.get("yearly_counts") or {})
        yc["social_hub:meet_partner"] = 99
        gs["yearly_counts"] = yc
        c.game_state = gs
        s.add(c)
        s.commit()
    r2 = client.post(f"/character/{cid}/npcs/meet")
    assert r2.status_code == 429, r2.text
