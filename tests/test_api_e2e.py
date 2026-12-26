"""End-to-end FastAPI integration tests using isolated SQLite (zero external services)."""

from __future__ import annotations

import os
import sys
from pathlib import Path
from unittest.mock import AsyncMock

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, SQLModel, create_engine

# Ensure SelfyAPI is importable & dummy env vars exist before importing app
API_ROOT = Path(__file__).resolve().parent.parent
if str(API_ROOT) not in sys.path:
    sys.path.insert(0, str(API_ROOT))

os.environ["DATABASE_URL"] = "sqlite://"
os.environ["SECRET_KEY"] = "test-secret-key-for-pytest-only-32bytes"
os.environ["GEMINI_API_KEY"] = "test-key"

from SelfyAPI import database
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

    def _override_session():
        with Session(test_engine, expire_on_commit=False) as s:
            yield s

    # Isolate lifespan & external Gemini services completely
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

    # 6. Economy: Bazaar endpoint works end-to-end
    with Session(db_engine) as s:
        ch = s.get(Character, ch_id)
        ch.cash = 100000
        s.add(ch)
        s.commit()
    bazaar_res = c.post(f"/lifestyle/{char_id}/bazaar/buy", json={"item_id": "branded_sneakers", "payment": "cash"})
    assert bazaar_res.status_code == 200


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

    # Force proposal to succeed (0.85 < 0.95) while parent initial approval fails (0.85 >= ~0.24)
    monkeypatch.setattr(stdlib_random, "random", lambda: 0.85)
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

    # Resolve prompt via unified endpoint ("beg_parents" -> parents cave -> choose_wedding_scale!)
    monkeypatch.setattr(stdlib_random, "random", lambda: 0.05)
    resolved = c.post(
        f"/life/{char_id}/prompt-choice",
        json={"event_id": "parent_marriage_approval", "choice_id": "beg_parents"},
    )
    assert resolved.status_code == 200
    ch_mid2 = c.get(f"/character/{char_id}").json()
    assert ch_mid2["game_state"].get("pending_prompt", {}).get("event_id") == "choose_wedding_scale"

    # Now pick wedding scale -> clears pending_prompt & completes marriage!
    scale_res = c.post(
        f"/life/{char_id}/prompt-choice",
        json={"event_id": "choose_wedding_scale", "choice_id": "court_marriage"},
    )
    assert scale_res.status_code == 200
    ch_now = c.get(f"/character/{char_id}").json()
    assert ch_now["game_state"].get("pending_prompt") is None
    assert ch_now["marital_status"] == "Married"

    # Now age-up succeeds and clears yearly_counts
    aged = c.patch(f"/life/{char_id}/age_up")
    assert aged.status_code == 200
    assert aged.json()["character"]["age"] == 27
    assert aged.json()["character"]["game_state"].get("yearly_counts", {}) == {}


def test_tombstone_badge_and_continue_as_child_dynasty(client):
    from SelfyAPI.models.character import Gender
    from SelfyAPI.models.finances import Asset, AssetType

    c, db_engine = client
    _register_and_login(c, "dynasty_tester")
    birth = c.post("/life/birth", json={
        "first_name": "Meera",
        "last_name": "Nair",
        "country": "IN",
        "state": "Kerala",
        "gender": "Female",
    })
    assert birth.status_code == 200
    parent_id = birth.json()["id"]
    p_uuid = __import__("uuid").UUID(parent_id)

    with Session(db_engine) as s:
        parent = s.get(Character, p_uuid)
        parent.age = 75
        parent.stage = Stage.ELDER
        parent.alive = False
        parent.cash = 12000000  # ₹1.2 Cr liquid
        parent.job_title = "Film & OTT Lead Actor"
        parent.tags = ["School_Dropout"]
        s.add(parent)

        # Surviving spouse + 2 living children
        spouse = NPC(
            char_id=p_uuid, first_name="Vikram", last_name="Nair",
            age=76, gender=Gender.MALE, role=NPCRole.SPOUSE, alive=True, is_significant=True,
        )
        kid1 = NPC(
            char_id=p_uuid, first_name="Nithya", last_name="Nair",
            age=42, gender=Gender.FEMALE, role=NPCRole.CHILD, alive=True, is_significant=True,
        )
        kid2 = NPC(
            char_id=p_uuid, first_name="Arjun", last_name="Nair",
            age=38, gender=Gender.MALE, role=NPCRole.CHILD, alive=True, is_significant=True,
        )
        s.add_all([spouse, kid1, kid2])
        s.add(Asset(character_id=p_uuid, type=AssetType.HOUSE, name="Ancestral Villa", current_value=5000000))
        s.commit()
        kid1_id = str(kid1.id)

    # 1. Tombstone returns Crorepati Royalty (owns Ancestral Villa)
    tomb = c.get(f"/character/{parent_id}/tombstone")
    assert tomb.status_code == 200
    assert tomb.json()["badge"]["id"] == "crorepati_royalty"
    assert tomb.json()["generation"] == 1

    # 2. Continue as Nithya (Gen 2!)
    cont = c.post(f"/life/{parent_id}/continue-as-child", json={"child_npc_id": kid1_id})
    assert cont.status_code == 200
    heir = cont.json()
    assert heir["first_name"] == "Nithya"
    assert heir["last_name"] == "Nair"
    assert heir["age"] == 42
    assert heir["cash"] == 6000000  # ₹1.2 Cr liquid split across 2 living kids
    assert heir["game_state"]["generation"] == 2
    assert "Nepo_Legacy" in heir["tags"]
    assert heir["appeal"] == 85
    assert heir["savvy"] == 35

    # 3. Verify bloodline continuity NPCs & inherited property deed
    heir_npcs = c.get(f"/character/{heir['id']}/npcs").json()
    roles = {(n["first_name"], n["role"], n["alive"]) for n in heir_npcs}
    assert ("Meera", "Mother", False) in roles
    assert ("Vikram", "Father", True) in roles
    assert ("Arjun", "Sibling", True) in roles

    heir_full = c.get(f"/character/{heir['id']}").json()
    assert any(a["name"] == "Ancestral Villa" for a in heir_full["assets"])
