from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    database_url: str
    redis_url: str
    redis_token: str
    secret_key: str
    gemini_api_key: str
    selfy_gemini_model: str = "gemini-flash-lite-latest"
    selfy_embedding_model: str = "gemini-embedding-2"
    env_state: str = "prod"
    avatar_provider: str = "figma"
    avatar_base_url: str = "http://localhost:8000"
    figma_token: str = ""

    class Config:
        env_file = ".env"
        extra = "ignore"

settings = Settings() # type: ignore