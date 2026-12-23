from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://bugkstu:bugkstu@localhost:5432/bugkstu"
    users_service_url: str = "https://uadmin.kstu.kg"
    admin_login: str = "admin"
    admin_password: str = "blackpink"
    secret_key: str = "dev-secret-change-me"
    cookie_secure: bool = False


settings = Settings()


def sqlalchemy_url(url: str) -> str:
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://") :]
    if url.startswith("postgresql://") and "+psycopg" not in url:
        url = url.replace("postgresql://", "postgresql+psycopg://", 1)
    return url
