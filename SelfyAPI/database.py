import sqlmodel
from sqlalchemy import text
from .config import settings

from .models.user import User
from .models.character import Character
from .models.event import LifeEvent
from .models.finances import Asset, Debt, Investment
from .models.npc import NPC
from .models.skill import CharacterSkill

engine = sqlmodel.create_engine(
    settings.database_url,
    pool_pre_ping=True,
    pool_recycle=1800,
)

def create_db_and_tables():
    sqlmodel.SQLModel.metadata.create_all(engine)
    if engine.dialect.name == "postgresql":
        with engine.connect().execution_options(isolation_level="AUTOCOMMIT") as conn:
            conn.execute(text("ALTER TYPE npcrole ADD VALUE IF NOT EXISTS 'Sibling'"))

def get_session():
    with sqlmodel.Session(engine, expire_on_commit=False) as session:
        yield session