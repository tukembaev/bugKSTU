import httpx
from fastapi import HTTPException, Request

from app.config import settings


def extract_token(request: Request) -> str | None:
    token = request.cookies.get("access_token")
    if token:
        return token
    auth = request.headers.get("Authorization") or ""
    if auth.startswith("Bearer "):
        value = auth.split(" ", 1)[1].strip()
        return value or None
    return None


def fio_from_me(data: dict) -> str:
    parts = [data.get("last_name"), data.get("first_name"), data.get("middle_name")]
    name = " ".join(part.strip() for part in parts if isinstance(part, str) and part.strip())
    return (name or (data.get("email") or ""))[:255]


def unwrap_me(payload):
    if not isinstance(payload, dict):
        return None
    if payload.get("id") or payload.get("uuid"):
        return payload
    for key in ("data", "user", "result"):
        nested = payload.get(key)
        if isinstance(nested, dict) and (nested.get("id") or nested.get("uuid")):
            return nested
    return payload if isinstance(payload, dict) else None


def fetch_current_user(request: Request) -> tuple[str, str]:
    token = extract_token(request)
    if not token:
        raise HTTPException(status_code=401, detail="Нет сессии")

    url = f"{settings.users_service_url.rstrip('/')}/users/api/v1/users/me/"
    try:
        response = httpx.get(
            url,
            headers={"Authorization": f"Bearer {token}"},
            timeout=3.0,
        )
    except Exception:
        raise HTTPException(status_code=401, detail="Сессия не подтверждена")

    if response.status_code != 200:
        raise HTTPException(status_code=401, detail="Сессия не подтверждена")

    try:
        payload = response.json()
    except Exception:
        raise HTTPException(status_code=401, detail="Сессия не подтверждена")

    data = unwrap_me(payload)
    if not data:
        raise HTTPException(status_code=401, detail="Сессия не подтверждена")

    user_id = data.get("id") or data.get("uuid")
    if not user_id:
        raise HTTPException(status_code=401, detail="Сессия не подтверждена")

    return str(user_id), fio_from_me(data)
