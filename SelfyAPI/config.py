from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str
    secret_key: str
    gemini_api_key: str
    selfy_gemini_model: str = "gemini-flash-lite-latest"
    env_state: str = "prod"
    avatar_provider: str = "figma"
    avatar_base_url: str = "http://localhost:8000"
    figma_token: str = ""


settings = Settings()  # type: ignore