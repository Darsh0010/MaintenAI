from pathlib import Path
import secrets
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    database_url: str = "sqlite:///" + str(ROOT / "maintenai.db")
    secret_key: str = ""
    cors_origins: list[str] = ["http://localhost:5173", "http://localhost:8080"]
    demo_enabled: bool = True
    cookie_secure: bool = False
    model_config = SettingsConfigDict(env_file=str(ROOT / ".env"), extra="ignore")


settings = Settings()
if not settings.secret_key:
    key_file = ROOT / ".session-secret"
    if not key_file.exists():
        key_file.write_text(secrets.token_hex(32))
        key_file.chmod(0o600)
    settings.secret_key = key_file.read_text().strip()
if len(settings.secret_key) < 32:
    raise RuntimeError("SECRET_KEY must contain at least 32 characters")
