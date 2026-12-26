"""Round 2 API integration tests (dynasty guard, JWT type, logout, FreeOwnedCharDep, rate limits, read-only /npcs)."""

from __future__ import annotations

import os
import sys
import uuid
from pathlib import Path
from unittest.mock import AsyncMock

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, SQLModel, create_engine

API_ROOT = Path(__file__).resolve().parent.parent
if str(API_ROOT) not in sys.path:
    sys.path.insert(0, str(API_ROOT))

os.environ["DATABASE_URL"] = "sqlite://"
os.environ["SECRET_KEY"] = "test-secret-key-for-pytest-only-32bytes"
os.environ["GEMINI_API_KEY"] = "test-key"

from SelfyAPI import database
from SelfyAPI.database import get_session
from SelfyAPI.main import app
from SelfyAPI.models.character import Character, Gender, Stage
from SelfyAPI.models.npc import NPC, NPCRole
from SelfyAPI.security import create_access_token, create_refresh_token
import SelfyAPI.routers.life as life_router
import SelfyAPI.services.engine_bridge as bridge


@pytest.fixture()
def client(monkeypatch):
    test_engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    SQLModel.metadata.create_all(test_engine)

    def _override_session():
        with Session(test_engine, expire_on_commit=False) as s:
            yield s

    monkeypatch.setattr(database, "create_db_and_tables", lambda: None)
    monkeypatch.setattr(bridge, "embed_and_save", AsyncMock())
    monkeypatch.setattr(bridge, "generate_flavor", AsyncMock())
    monkeypatch.setattr(bridge, "generate_eulogy", AsyncMock(return_value="Rest in peace."))
    monkeypatch.setattr(life_router, "embed_and_save", AsyncMock())

    app.dependency_overrides[get_session] = _override_session

    with TestClient(app, base_url="https://testserver") as c:
        yield c, test_engine

    app.dependency_overrides.clear()


def _register_and_login(client: TestClient, username: str, password: str = "pass1234"):
    assert client.post("/auth/register", json={"username": username, "password": password}).status_code == 200
    assert client.post("/auth/login", data={"username": username, "password": password}).status_code == 200


def _birth(client: TestClient) -> str:
    r = client.post("/life/birth", json={
        "first_name": "Aarav", "last_name": "Sharma", "country": "IN", "state": "Delhi", "gender": "Male",
    })
    assert r.status_code == 200
    return r.json()["id"]


def test_jwt_type_confusion_rejected_and_logout_clears_cookies(client):
    c, _ = client
    _register_and_login(c, "jwt_user")

    # 1. Refresh token placed in access_token cookie MUST be rejected (401)
    ref_tok = create_refresh_token({"sub": "jwt_user"})
    bad_access_client = TestClient(app, base_url="https://testserver")
    bad_access_client.cookies.set("access_token", f"Bearer {ref_tok}")
    assert bad_access_client.get("/auth/me").status_code == 401

    # 2. Access token placed in refresh_token cookie MUST be rejected (401)
    acc_tok = create_access_token({"sub": "jwt_user"})
    bad_refresh_client = TestClient(app, base_url="https://testserver")
    bad_refresh_client.cookies.set("refresh_token", acc_tok)
    assert bad_refresh_client.post("/auth/refresh").status_code == 401

    # 3. POST /auth/logout clears both cookies
    out = c.post("/auth/logout")
    assert out.status_code == 200
    set_cookie_hdr = " ".join(out.headers.get_list("set-cookie"))
    assert "access_token=" in set_cookie_hdr
    assert "refresh_token=" in set_cookie_hdr


def test_continue_as_child_blocked_second_time(client):
    c, db_engine = client
    _register_and_login(c, "dynasty_guard_user")
    parent_id = _birth(c)

    with Session(db_engine) as s:
        parent = s.get(Character, uuid.UUID(parent_id))
        parent.alive = False
        parent.age = 72
        parent.cash = 5_000_000
        child = NPC(
            char_id=parent.id, first_name="Meera", last_name="Sharma",
            age=25, gender=Gender.FEMALE, role=NPCRole.CHILD, alive=True, is_significant=True,
        )
        s.add_all([parent, child])
        s.commit()
        s.refresh(child)
        child_id = str(child.id)

    first = c.post(f"/life/{parent_id}/continue-as-child", json={"child_npc_id": child_id})
    assert first.status_code == 200

    second = c.post(f"/life/{parent_id}/continue-as-child", json={"child_npc_id": child_id})
    assert second.status_code == 400
    assert "already continued" in second.json()["detail"].lower()


def test_free_owned_char_dep_blocks_prison_on_outside_routes(client):
    c, db_engine = client
    _register_and_login(c, "prison_gate_user")
    char_id = _birth(c)

    with Session(db_engine) as s:
        ch = s.get(Character, uuid.UUID(char_id))
        ch.age = 25
        ch.stage = Stage.PRISON
        ch.cash = 10_000_000
        s.add(ch)
        s.commit()

    assert c.post(f"/self/{char_id}/skills/enroll", json={"category_id": "music", "option_id": "guitar"}).status_code == 403
    assert c.post(f"/lifestyle/{char_id}/bazaar/buy", json={"item_id": "streetwear", "payment": "cash"}).status_code == 403
    assert c.post(f"/v3/{char_id}/zoo/open_sanctuary", json={}).status_code == 403
    assert c.post(f"/participate/{char_id}/club/join?club=coding").status_code == 403
    assert c.post(f"/office/{char_id}/resign").status_code == 403


def test_lifestyle_rate_limits_429_and_readonly_npcs(client, monkeypatch):
    c, db_engine = client
    _register_and_login(c, "ratelimit_user")
    char_id = _birth(c)

    with Session(db_engine) as s:
        ch = s.get(Character, uuid.UUID(char_id))
        ch.age = 25
        ch.stage = Stage.ADULT
        ch.cash = 5_000_000
        # Add an NPC with avatar_url=None to verify GET /npcs performs ZERO DB writes
        ghost_npc = NPC(
            char_id=ch.id, first_name="Blank", last_name="Avatar",
            age=25, gender=Gender.MALE, role=NPCRole.FRIEND, alive=True, avatar_url=None,
        )
        s.add_all([ch, ghost_npc])
        s.commit()

    # 1. GET /character/{char_id}/npcs must NOT call commit or mutate avatar_url
    commits = []
    orig_commit = Session.commit

    def _spy_commit(self, *args, **kwargs):
        commits.append(True)
        return orig_commit(self, *args, **kwargs)

    monkeypatch.setattr(Session, "commit", _spy_commit)
    npcs_res = c.get(f"/character/{char_id}/npcs")
    assert npcs_res.status_code == 200
    assert commits == []
    monkeypatch.setattr(Session, "commit", orig_commit)

    # 2. bazaar/buy: 5/yr -> 6th returns 429
    for _ in range(5):
        assert c.post(f"/lifestyle/{char_id}/bazaar/buy", json={"item_id": "branded_sneakers", "payment": "cash"}).status_code == 200
    assert c.post(f"/lifestyle/{char_id}/bazaar/buy", json={"item_id": "branded_sneakers", "payment": "cash"}).status_code == 429


def test_rotating_flavor_variant_pool(monkeypatch):
    from fastapi import BackgroundTasks
    from SelfyAPI.services import llm

    saved_cache = dict(llm._FLAVOR_CACHE)
    saved_preloaded = llm._FLAVOR_PRELOADED
    saved_inflight = set(llm._INFLIGHT_FLAVORS)
    try:
        llm._FLAVOR_CACHE.clear()
        llm._INFLIGHT_FLAVORS.clear()
        llm._FLAVOR_PRELOADED = True

        eid = "test_rot:abc12345"
        tone = "chaotic"
        base = "Original line."

        # 1. Cold miss: returns base and queues v1.0 once (deduped on concurrent call)
        bg1 = BackgroundTasks()
        assert llm.resolve_flavor(eid, base, tone, None, bg1) == base
        assert len(bg1.tasks) == 1
        assert bg1.tasks[0].args == (eid, "1.0", base, tone, ())

        bg_dup = BackgroundTasks()
        assert llm.resolve_flavor(eid, base, tone, None, bg_dup) == base
        assert len(bg_dup.tasks) == 0

        # 2. v1.0 cached: returns v1.0 and queues v2.0 avoiding v1.0
        llm._INFLIGHT_FLAVORS.clear()
        llm._FLAVOR_CACHE[f"event:{eid}:{tone}:v1.0"] = "Variant one."
        bg2 = BackgroundTasks()
        assert llm.resolve_flavor(eid, base, tone, None, bg2) == "Variant one."
        assert len(bg2.tasks) == 1
        assert bg2.tasks[0].args == (eid, "2.0", base, tone, ("Variant one.",))

        # 3. All 3 variants cached: rotates across them with zero background tasks
        llm._INFLIGHT_FLAVORS.clear()
        llm._FLAVOR_CACHE[f"event:{eid}:{tone}:v2.0"] = "Variant two."
        llm._FLAVOR_CACHE[f"event:{eid}:{tone}:v3.0"] = "Variant three."
        seen = set()
        for _ in range(40):
            bg3 = BackgroundTasks()
            picked = llm.resolve_flavor(eid, base, tone, None, bg3)
            assert len(bg3.tasks) == 0
            seen.add(picked)
        assert seen == {"Variant one.", "Variant two.", "Variant three."}
    finally:
        llm._FLAVOR_CACHE.clear()
        llm._FLAVOR_CACHE.update(saved_cache)
        llm._FLAVOR_PRELOADED = saved_preloaded
        llm._INFLIGHT_FLAVORS.clear()
        llm._INFLIGHT_FLAVORS.update(saved_inflight)
