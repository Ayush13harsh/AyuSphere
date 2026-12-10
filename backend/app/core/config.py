import secrets
from typing import Literal
from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore", hide_input_in_errors=True)
    ENVIRONMENT: Literal["development", "test", "staging", "production"] = "production"
    SECRET_KEY: str = Field(default="", repr=False)
    MONGODB_URL: str = Field(default="mongodb://localhost:27017", repr=False)
    DB_NAME: str = "healthsos"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    GEMINI_NAVIGATION_ENABLED: bool = False
    GEMINI_API_KEY: str = Field(default="", repr=False)
    GEMINI_MODEL: str = "gemini-3.5-flash-lite"
    GOOGLE_MAPS_API_KEY: str = Field(default="", repr=False)
    TWILIO_ACCOUNT_SID: str = Field(default="", repr=False)
    TWILIO_AUTH_TOKEN: str = Field(default="", repr=False)
    TWILIO_PHONE_NUMBER: str = ""
    BREVO_API_KEY: str = Field(default="", repr=False)
    SMTP_FROM_EMAIL: str = ""
    CORS_ORIGINS: str = ""

    @field_validator("SECRET_KEY")
    @classmethod
    def require_signing_key(cls, value, info):
        if len(value.encode()) < 32 or value.lower().startswith(("your", "changeme", "placeholder")):
            if info.data.get("ENVIRONMENT") in {"development", "test"}:
                return secrets.token_hex(32)
            raise ValueError("Configure a stable SECRET_KEY of at least 32 bytes.")
        return value


settings = Settings()
