"""End-to-end FastAPI integration tests using isolated SQLite + fakeredis."""

from __future__ import annotations

import os
import sys
from pathlib import Path
from unittest.mock import AsyncMock

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, SQLModel, create_engine


class _FakeRedis:
    def __init__(self):
        self._store: dict[str, str] = {}

    async def ping(self):
        return True

    async def get(self, key: str):
        return self._store.get(key)

    async def set(self, key: str, value: str, **_kwargs):
        self._store[key] = value
        return True

    async def delete(self, *keys: str):
        for k in keys:
            self._store.pop(k, None)
        return len(keys)

# Ensure SelfyAPI is importable & dummy env vars exist before importing app
API_ROOT = Path(__file__).resolve().parent.parent
if str(API_ROOT) not in sys.path:
    sys.path.insert(0, str(API_ROOT))

os.environ["DATABASE_URL"] = "sqlite://"
os.environ["REDIS_URL"] = "https://localhost"
os.environ["REDIS_TOKEN"] = "test"
os.environ["SECRET_KEY"] = "test-secret-key-for-pytest-only-32bytes"
os.environ["GEMINI_API_KEY"] = "test-key"

from SelfyAPI import database, main as main_module
from SelfyAPI.cache import get_redis
from SelfyAPI.database import get_session
from SelfyAPI.main import app
from SelfyAPI.models.character import Character, Stage
from SelfyAPI.models.npc import NPC, NPCRole
import SelfyAPI.services.engine_bridge as bridge
import SelfyAPI.routers.life as life_router


@pytest.fixture()
def client(monkeypatch):
    test_engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    SQLModel.metadata.create_all(test_engine)
    fake_redis = _FakeRedis()

    def _override_session():
        with Session(test_engine, expire_on_commit=False) as s:
            yield s

    async def _override_redis():
        return fake_redis

    # Isolate lifespan & external services completely
    monkeypatch.setattr(database, "create_db_and_tables", lambda: None)
    monkeypatch.setattr(main_module, "redis_client", fake_redis)
    monkeypatch.setattr(bridge, "embed_and_save", AsyncMock())
    monkeypatch.setattr(bridge, "generate_flavor", AsyncMock())
    monkeypatch.setattr(bridge, "generate_eulogy", AsyncMock(return_value="Rest in peace."))
    monkeypatch.setattr(life_router, "embed_and_save", AsyncMock())

    app.dependency_overrides[get_session] = _override_session
    app.dependency_overrides[get_redis] = _override_redis

    with TestClient(app, base_url="https://testserver") as c:
        yield c, test_engine

    app.dependency_overrides.clear()


def _register_and_login(client: TestClient, username: str, password: str = "pass1234"):
    r = client.post("/auth/register", json={"username": username, "password": password})
    assert r.status_code == 200
    r = client.post("/auth/login", data={"username": username, "password": password})
    assert r.status_code == 200


def test_full_api_lifecycle_auth_clubs_raises_and_stars(client):
    c, db_engine = client

    # 1. Auth & birth
    _register_and_login(c, "bhargav_test")
    birth = c.post("/life/birth", json={
        "first_name": "Aarav",
        "last_name": "Sharma",
        "country": "IN",
        "state": "Delhi",
        "gender": "Male",
    })
    assert birth.status_code == 200
    char_id = birth.json()["id"]

    # 2. Unauthenticated / cross-user ownership blocked (IDOR fixed!)
    anon = TestClient(app, base_url="https://testserver")
    assert anon.get(f"/character/{char_id}").status_code == 401
    _register_and_login(anon, "intruder_user")
    assert anon.get(f"/character/{char_id}").status_code == 403
    assert anon.patch(f"/life/{char_id}/age_up").status_code == 403

    # 3. Age up to Pre-School (age 3) and earn star via draw_weird (POST!)
    for _ in range(3):
        r = c.patch(f"/life/{char_id}/age_up")
        assert r.status_code == 200
    res = c.post(f"/pre-school/{char_id}/action", json={"action_name": "draw_weird"})
    assert res.status_code == 200
    assert c.get(f"/pre-school/{char_id}/stars").json()["stars"] == 1

    # 4. Jump character to age 11 School & verify School core actions + Club join persists!
    with Session(db_engine) as s:
        ch = s.get(Character, ch_id := __import__("uuid").UUID(char_id))
        ch.age = 11
        ch.stage = Stage.SCHOOL
        s.add(ch)
        s.commit()

    school_acts = c.get(f"/school/{char_id}/actions").json()
    assert {"change_school", "participate", "drop_out"} <= {a["id"] for a in school_acts}
    assert c.get(f"/school/{char_id}/summary").status_code == 200

    join_res = c.post(f"/participate/{char_id}/club/join?club=coding")
    assert join_res.status_code == 200
    assert "Coding Club" in join_res.json()["title"]
    assert c.get(f"/participate/{char_id}/club").json()["key"] == "coding"

    # 5. Adult career apply + raise actually persists to DB!
    with Session(db_engine) as s:
        ch = s.get(Character, ch_id)
        ch.age = 25
        ch.stage = Stage.ADULT
        ch.tags = ["Premier Graduate"]
        ch.grades = 90
        ch.discipline = 100
        ch.savvy = 100
        ch.appeal = 100
        s.add(ch)
        s.commit()

    apply_res = c.post(f"/office/{char_id}/apply", json={"job_id": "software_architect"})
    assert apply_res.status_code == 200
    assert apply_res.json()["hired"] is True

    raise_res = c.post(f"/office/{char_id}/action", json={"action_name": "ask_for_raise"})
    assert raise_res.status_code == 200
    # Re-fetch character from DB to verify salary raise was committed!
    fetched = c.get(f"/character/{char_id}").json()
    assert fetched["salary"] == round(1800000 * 1.12)

    # 6. Economy: take loan -> buy investment -> sell investment -> repay debt
    loan = c.post(f"/lifestyle/{char_id}/estate/loan", json={"item_id": "personal_loan_small"})
    assert loan.status_code == 200
    inv = c.post(f"/lifestyle/{char_id}/estate/invest", json={"item_id": "fixed_deposit"})
    assert inv.status_code == 200
    ch_data = c.get(f"/character/{char_id}").json()
    assert len(ch_data["investments"]) == 1
    assert len(ch_data["debts"]) == 1
    inv_id = ch_data["investments"][0]["id"]
    debt_id = ch_data["debts"][0]["id"]
    assert c.post(f"/lifestyle/{char_id}/estate/sell/{inv_id}").status_code == 200
    assert c.post(f"/lifestyle/{char_id}/estate/repay/{debt_id}").status_code == 200
    ch_after = c.get(f"/character/{char_id}").json()
    assert len(ch_after["investments"]) == 0
    assert len(ch_after["debts"]) == 0


def test_blocking_prompt_choice_and_yearly_rate_limit(client, monkeypatch):
    import random as stdlib_random
    c, db_engine = client
    _register_and_login(c, "prompt_tester")
    birth = c.post("/life/birth", json={
        "first_name": "Rohan",
        "last_name": "Mehta",
        "country": "IN",
        "state": "Maharashtra",
        "gender": "Male",
    })
    assert birth.status_code == 200
    char_id = birth.json()["id"]
    ch_uuid = __import__("uuid").UUID(char_id)

    # Set adult age 26 with high-affection girlfriend & parents (from birth)
    with Session(db_engine) as s:
        ch = s.get(Character, ch_uuid)
        ch.age = 26
        ch.stage = Stage.ADULT
        ch.cash = 500000
        ch.appeal = 100
        partner = NPC(
            char_id=ch_uuid,
            first_name="Ananya",
            last_name="Verma",
            gender="Female",
            age=25,
            role=NPCRole.GIRLFRIEND,
            affection=100,
            trust=100,
            respect=90,
            alive=True,
        )
        s.add(ch)
        s.add(partner)
        s.commit()
        partner_id = str(partner.id)

    # Force parent initial approval roll to fail (0.95 >= 0.20) so blocking prompt fires
    monkeypatch.setattr(stdlib_random, "random", lambda: 0.95)
    prop = c.post(f"/npc/{char_id}/{partner_id}/interact", json={"action_name": "propose_marriage"})
    assert prop.status_code == 200
    body = prop.json()
    prompt = next((s for s in body.get("scenarios", []) if s["id"] == "parent_marriage_approval"), None)
    assert prompt is not None
    assert prompt["blocking"] is True

    # Confirm yearly_counts recorded the action in game_state
    ch_mid = c.get(f"/character/{char_id}").json()
    assert ch_mid["game_state"].get("yearly_counts", {}).get(f"npc:{partner_id}:propose_marriage") == 1
    assert ch_mid["game_state"].get("pending_prompt", {}).get("event_id") == "parent_marriage_approval"

    # Age-up must be blocked (409) until prompt is resolved
    blocked = c.patch(f"/life/{char_id}/age_up")
    assert blocked.status_code == 409

    # Resolve prompt via unified endpoint ("beg_parents" with deterministic 0.05 -> parents cave -> wedding!)
    monkeypatch.setattr(stdlib_random, "random", lambda: 0.05)
    resolved = c.post(
        f"/life/{char_id}/prompt-choice",
        json={"event_id": "parent_marriage_approval", "choice_id": "beg_parents"},
    )
    assert resolved.status_code == 200
    ch_now = c.get(f"/character/{char_id}").json()
    assert ch_now["game_state"].get("pending_prompt") is None
    assert ch_now["marital_status"] == "Married"

    # Now age-up succeeds and clears yearly_counts
    aged = c.patch(f"/life/{char_id}/age_up")
    assert aged.status_code == 200
    assert aged.json()["character"]["age"] == 27
    assert aged.json()["character"]["game_state"].get("yearly_counts", {}) == {}
