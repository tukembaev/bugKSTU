from fastapi import HTTPException, Request, Response
from itsdangerous import BadSignature, URLSafeSerializer

from app.config import settings

COOKIE_NAME = "bugkstu_admin"
_serializer = URLSafeSerializer(settings.secret_key, salt="bugkstu-admin")


def make_admin_cookie() -> str:
    return _serializer.dumps({"login": settings.admin_login})


def read_admin_cookie(token: str | None) -> str | None:
    if not token:
        return None
    try:
        data = _serializer.loads(token)
    except BadSignature:
        return None
    login = data.get("login") if isinstance(data, dict) else None
    if login != settings.admin_login:
        return None
    return login


def set_admin_cookie(response: Response) -> None:
    response.set_cookie(
        key=COOKIE_NAME,
        value=make_admin_cookie(),
        httponly=True,
        samesite="lax",
        path="/",
        secure=settings.cookie_secure,
    )


def clear_admin_cookie(response: Response) -> None:
    response.delete_cookie(
        key=COOKIE_NAME,
        path="/",
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
    )


def require_admin(request: Request) -> str:
    login = read_admin_cookie(request.cookies.get(COOKIE_NAME))
    if not login:
        raise HTTPException(status_code=401, detail="Нужна авторизация администратора")
    return login
