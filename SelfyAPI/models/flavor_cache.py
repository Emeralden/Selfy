from sqlmodel import Field, SQLModel


class FlavorCache(SQLModel, table=True):
    """Persistent cache for Gemini-rewritten scenario flavor text (backed by RAM LRU in llm.py)."""

    cache_key: str = Field(primary_key=True)
    text: str
