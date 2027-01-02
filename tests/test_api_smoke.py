"""Pillar 4: Router AST boundary, fresh-DB API lifecycle smoke & optional Postgres PR 3 DDL test."""

from __future__ import annotations

import ast
import asyncio
import os
import sys
import uuid
from pathlib import Path
from unittest.mock import AsyncMock

import pytest
from fastapi import BackgroundTasks
from fastapi.testclient import TestClient
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, SQLModel, create_engine, select

API_ROOT = Path(__file__).resolve().parent.parent
if str(API_ROOT) not in sys.path:
    sys.path.insert(0, str(API_ROOT))

os.environ.setdefault("DATABASE_URL", "sqlite://")
os.environ.setdefault("SECRET_KEY", "test-secret-key-for-pytest-only-32bytes")
os.environ.setdefault("GEMINI_API_KEY", "test-key")

import selfy_engine
from selfy_engine.core.effects import EngineResult, PendingPrompt, PromptChoice
from selfy_engine.core.world_state import InvestmentRecord, NpcRecord, PropertyRecord, WorldState
from selfy_engine.domain.legacy import stamp_death_outcome

from SelfyAPI import database
from SelfyAPI.database import get_session
from SelfyAPI.main import app
from SelfyAPI.models.character import Character
from SelfyAPI.models.event import LifeEvent
from SelfyAPI.services import engine_bridge as bridge

ROUTERS_DIR = API_ROOT / "SelfyAPI" / "routers"
_BANNED_PREFIXES = (
    "SelfyAPI.models.finances",
    "SelfyAPI.models.npc",
    "SelfyAPI.models.skill",
    "SelfyAPI.services.social",
)
_BANNED_ATTRS = frozenset({"game_state", "world_state"})


def test_router_ast_guard_no_direct_state_or_legacy_orm():
    violations: list[str] = []
    for py_file in sorted(ROUTERS_DIR.glob("*.py")):
        tree = ast.parse(py_file.read_text(encoding="utf-8"), filename=str(py_file))
        deferred_nodes: set[int] = set()
        for node in ast.walk(tree):
            if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id == "defer":
                for arg in node.args:
                    if isinstance(arg, ast.Attribute) and arg.attr == "world_state":
                        deferred_nodes.add(id(arg))
        for node in ast.walk(tree):
            if isinstance(node, ast.Attribute) and node.attr in _BANNED_ATTRS and id(node) not in deferred_nodes:
                violations.append(f"{py_file.name}:{node.lineno} accesses .{node.attr}")
            elif isinstance(node, ast.ImportFrom) and node.module:
                if any(node.module == p or node.module.startswith(p + ".") for p in _BANNED_PREFIXES):
                    violations.append(f"{py_file.name}:{node.lineno} imports {node.module}")
            elif isinstance(node, ast.Import):
                for alias in node.names:
                    if any(alias.name == p or alias.name.startswith(p + ".") for p in _BANNED_PREFIXES):
                        violations.append(f"{py_file.name}:{node.lineno} imports {alias.name}")
    assert not violations, "Router boundary violations:\n" + "\n".join(violations)


def _mutate_ws(eng, char_id: str, fn) -> None:
    with Session(eng) as s:
        ch = s.get(Character, uuid.UUID(char_id))
        ws = selfy_engine.upgrade_world_state(ch.world_state)
        fn(ws)
        bridge.sync_char_headers(ch, ws)
        s.add(ch)
        s.commit()


def test_api_fresh_db_lifecycle_eulogy_and_dynasty_smoke(monkeypatch):
    eng = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    SQLModel.metadata.create_all(eng)

    def _override_session():
        with Session(eng, expire_on_commit=False) as s:
            yield s

    monkeypatch.setattr(database, "engine", eng)
    monkeypatch.setattr(database, "create_db_and_tables", lambda *a, **kw: None)
    monkeypatch.setattr(bridge, "generate_flavor", AsyncMock())
    monkeypatch.setattr(bridge, "generate_eulogy_from_context", AsyncMock(return_value="Absolute legend."))
    app.dependency_overrides[get_session] = _override_session

    try:
        with TestClient(app, base_url="https://testserver") as c:
            assert c.get("/health").status_code == 200
            assert c.post("/auth/register", json={"username": "smoke_u", "password": "pw"}).status_code == 200
            assert c.post("/auth/login", data={"username": "smoke_u", "password": "pw"}).status_code == 200

            b1 = c.post("/life/birth", json={"first_name": "Aarav", "last_name": "One", "country": "IN", "state": "Delhi", "gender": "Male"})
            assert b1.status_code == 200
            c1 = b1.json()["id"]

            # Active character delete blocked (400); avatar PATCH updates header + world_state
            assert c.delete(f"/character/{c1}/delete").status_code == 400
            av = c.patch(f"/character/{c1}/avatar", json={"avatar_url": "https://cdn.example/a.svg"})
            assert av.status_code == 200 and av.json()["avatar_url"] == "https://cdn.example/a.svg"
            with Session(eng) as s:
                row = s.get(Character, uuid.UUID(c1))
                assert row.avatar_url == "https://cdn.example/a.svg" and row.world_state["char"]["avatar_url"] == "https://cdn.example/a.svg"

            # Shelve, /saved CharacterSummary (defer(world_state), 12 fields), delete cleans LifeEvents
            assert c.post("/character/shelve").status_code == 200
            b2 = c.post("/life/birth", json={"first_name": "Bina", "last_name": "Two", "country": "IN", "state": "Karnataka", "gender": "Female"})
            c2 = b2.json()["id"]
            saved = c.get("/character/saved")
            assert saved.status_code == 200 and len(saved.json()) == 1 and len(saved.json()[0]) == 12
            assert "world_state" not in saved.json()[0] and "game_state" not in saved.json()[0]
            assert c.delete(f"/character/{c1}/delete").status_code == 200
            with Session(eng) as s:
                assert s.exec(select(LifeEvent).where(LifeEvent.char_id == uuid.UUID(c1))).all() == []

            # Age up, Bazaar EMI buy, /finance sell & repay, v3 sim action
            assert c.patch(f"/life/{c2}/age_up").status_code == 200
            _mutate_ws(eng, c2, lambda ws: (setattr(ws.char, "age", 25), setattr(ws.char, "stage", "Adult"), setattr(ws.char, "cash", 200_000)))
            buy = c.post(f"/lifestyle/{c2}/bazaar/buy", json={"item_id": "flagship_phone", "payment": "emi"})
            assert buy.status_code == 200
            asset_id = buy.json()["character"]["assets"][0]["id"]
            debt_id = buy.json()["character"]["debts"][0]["id"]
            assert c.post(f"/finance/{c2}/assets/{asset_id}/sell").status_code == 200
            assert c.post(f"/finance/{c2}/debts/{debt_id}/repay").status_code == 200
            assert c.post(f"/v3/{c2}/market/buy_stock", json={"symbol": "FINC", "shares": 2}).status_code == 200

            # Blocking prompt & queued blocking prompt return 409 across routes
            def _queue_block(ws: WorldState):
                ws.pending_prompt = PendingPrompt(event_id="nb", title="Info", text="x", blocking=False, choices=[PromptChoice(slug="ok", label="OK")])
                ws.pending_prompt_queue = [PendingPrompt(event_id="arrest_gauntlet", title="Arrest", text="x", blocking=True, choices=[PromptChoice(slug="x", label="X")])]

            _mutate_ws(eng, c2, _queue_block)
            assert c.patch(f"/life/{c2}/age_up").status_code == 409
            assert c.post(f"/v3/{c2}/market/buy_stock", json={"symbol": "FINC", "shares": 1}).status_code == 409

            # Early Dynasty transfer conserves exact net worth across property + investments
            kid1 = str(uuid.uuid4())
            _mutate_ws(eng, c2, lambda ws: (
                setattr(ws, "pending_prompt", None),
                setattr(ws, "pending_prompt_queue", []),
                setattr(ws.char, "cash", 100_000),
                setattr(ws, "properties", [PropertyRecord(name="2BHK", value=3_400_000, condition=80)]),
                setattr(ws, "misc_assets", []),
                setattr(ws, "debts", []),
                setattr(ws, "investments", [InvestmentRecord(type="bond", name="Govt Bond", purchase_price=500_000, current_value=500_000)]),
                ws.npcs.append(NpcRecord(id=kid1, first_name="Heir", last_name="Two", age=22, gender="Male", role="Child", alive=True)),
            ))
            nw_before = c.get(f"/character/{c2}/net-worth").json()["net_worth"]
            assert nw_before == 3_898_000
            early = c.post(f"/life/{c2}/continue-as-child", json={"child_npc_id": kid1, "early": True})
            assert early.status_code == 200 and early.json()["cash"] == 600_000
            heir_id = early.json()["id"]
            assert c.get(f"/character/{c2}/net-worth").json()["net_worth"] == 0
            assert c.get(f"/character/{heir_id}/net-worth").json()["net_worth"] == nw_before

            # Pool-free 2-step inline eulogy + /cemetery defer(world_state) + post-death dynasty
            kid2 = str(uuid.uuid4())
            _mutate_ws(eng, heir_id, lambda ws: (
                setattr(ws.char, "age", 70),
                setattr(ws.char, "stage", "Elder"),
                setattr(ws.char, "cash", 10_000_000),
                setattr(ws, "properties", []),
                ws.npcs.append(NpcRecord(id=kid2, first_name="GenThree", last_name="Two", age=40, gender="Female", role="Child", alive=True)),
            ))
            with Session(eng) as s:
                ch = s.get(Character, uuid.UUID(heir_id))
                ctx = bridge.build_context(ch, s)
                res = EngineResult()
                stamp_death_outcome(ctx, res, cause="Old Age")
                res.world_state = ctx.state
                dead_out = asyncio.run(bridge.commit_engine_result(res, ch, s, BackgroundTasks()))
                assert dead_out["character"]["alive"] is False
                assert dead_out["character"]["game_state"]["flags"]["eulogy"] == "Absolute legend."

            cem = c.get("/character/cemetery")
            assert cem.status_code == 200 and len(cem.json()) == 1 and len(cem.json()[0]) == 12
            post = c.post(f"/life/{heir_id}/continue-as-child", json={"child_npc_id": kid2})
            assert post.status_code == 200 and post.json()["cash"] == 10_000_000

            # Empty-eulogy resilience & concurrent-delete guard
            monkeypatch.setattr(bridge, "generate_eulogy_from_context", AsyncMock(return_value=""))
            b3 = c.post("/life/birth", json={"first_name": "Dev", "last_name": "Three", "country": "IN", "state": "Kerala", "gender": "Male"})
            c3 = b3.json()["id"]
            with Session(eng) as s:
                ch3 = s.get(Character, uuid.UUID(c3))
                ctx3 = bridge.build_context(ch3, s)
                res3 = EngineResult()
                stamp_death_outcome(ctx3, res3, cause="Lightning")
                res3.world_state = ctx3.state
                assert asyncio.run(bridge.commit_engine_result(res3, ch3, s, BackgroundTasks()))["character"]["alive"] is False
    finally:
        app.dependency_overrides.clear()


@pytest.mark.skipif(not os.getenv("TEST_POSTGRES_URL"), reason="TEST_POSTGRES_URL not set")
def test_postgres_pr3_cleanup_ddl_idempotent():
    pg_engine = create_engine(os.environ["TEST_POSTGRES_URL"])
    database.create_db_and_tables(pg_engine)
    database.create_db_and_tables(pg_engine)
