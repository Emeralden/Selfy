import sqlmodel
from sqlalchemy import text

from .config import settings
from .models.user import User
from .models.character import Character
from .models.event import LifeEvent
from .models.flavor_cache import FlavorCache

_engine_kwargs: dict = {}
if not settings.database_url.startswith("sqlite"):
    # pool_recycle=240 refreshes idle sockets before Neon's 5-min auto-suspend
    # without paying a ~150-300ms SELECT 1 pre-ping tax on every single request.
    _engine_kwargs.update(pool_recycle=240, pool_size=10, max_overflow=20)

engine = sqlmodel.create_engine(
    settings.database_url,
    **_engine_kwargs,
)

_MONEY_COLUMNS = {
    "character": ["cash"],
}

_DEPRECATED_CHARACTER_COLS: tuple[str, ...] = (
    "body", "mind", "joy", "appeal", "savvy",
    "marital_status", "fertility", "immunity",
    "discipline", "sociability", "karma",
    "grades", "university_tier", "salary",
    "tags", "game_state",
)

_RETIRED_LEGACY_TABLES: tuple[str, ...] = (
    "npc", "asset", "investment", "debt", "characterskill",
)


def create_db_and_tables(bind_engine=None):
    target = bind_engine or engine
    sqlmodel.SQLModel.metadata.create_all(target)
    if target.dialect.name == "postgresql":
        with target.connect().execution_options(isolation_level="AUTOCOMMIT") as conn:
            conn.execute(text("ALTER TYPE stage ADD VALUE IF NOT EXISTS 'Intermediate'"))
            conn.execute(text("ALTER TABLE character ADD COLUMN IF NOT EXISTS job_title VARCHAR"))
            conn.execute(text("ALTER TABLE character ADD COLUMN IF NOT EXISTS world_state JSONB"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_character_alive ON character (alive)"))
            # Post-soak PR 3 cleanup: gated strictly on zero NULL world_state rows so boot DDL can never nuke unmigrated data.
            retired_sql = ", ".join(_RETIRED_LEGACY_TABLES)
            drop_cols_sql = " ".join(
                f'ALTER TABLE "character" DROP COLUMN IF EXISTS "{col}";'
                for col in _DEPRECATED_CHARACTER_COLS
            )
            conn.execute(text(
                'DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM "character" WHERE world_state IS NULL) THEN '
                "IF EXISTS (SELECT 1 FROM information_schema.columns "
                "WHERE table_name='character' AND column_name='world_state' AND is_nullable='YES') "
                'THEN ALTER TABLE "character" ALTER COLUMN "world_state" SET NOT NULL; END IF; '
                f"DROP TABLE IF EXISTS {retired_sql} CASCADE; "
                f"{drop_cols_sql} "
                "END IF; END $$;"
            ))
            for table, cols in _MONEY_COLUMNS.items():
                for col in cols:
                    conn.execute(text(
                        "DO $$ BEGIN IF EXISTS (SELECT 1 FROM information_schema.columns "
                        f"WHERE table_name='{table}' AND column_name='{col}' AND data_type='integer') "
                        f'THEN ALTER TABLE "{table}" ALTER COLUMN "{col}" TYPE BIGINT; END IF; END $$;'
                    ))


def get_session():
    with sqlmodel.Session(engine, expire_on_commit=False) as session:
        yield session
