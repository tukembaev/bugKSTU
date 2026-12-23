import json
from urllib.parse import unquote

MAX_JSON_CHARS = 32_000
SENSITIVE_PARTS = ("password", "token", "authorization", "cookie", "csrf")
DROP_HEADERS = {"authorization", "cookie", "set-cookie"}


def is_sensitive(key: str) -> bool:
    normalized = str(key).lower().replace("-", "_")
    return any(part in normalized for part in SENSITIVE_PARTS)


def sanitize(value):
    if isinstance(value, dict):
        cleaned = {}
        for key, item in value.items():
            if is_sensitive(key):
                continue
            cleaned[str(key)] = sanitize(item)
        return cleaned
    if isinstance(value, (list, tuple)):
        return [sanitize(item) for item in value]
    return value


def sanitize_headers(value):
    if not isinstance(value, dict):
        return {}
    cleaned = {}
    for key, item in value.items():
        if str(key).lower() in DROP_HEADERS or is_sensitive(key):
            continue
        cleaned[str(key)] = sanitize(item)
    return cleaned


def cap_json(value):
    if value is None:
        return None
    try:
        encoded = json.dumps(value, ensure_ascii=False, default=str)
    except TypeError:
        encoded = str(value)
        value = encoded
    if len(encoded) <= MAX_JSON_CHARS:
        return value
    return {"_truncated": True, "preview": encoded[:MAX_JSON_CHARS]}


def strip_query_secrets(raw: str) -> str:
    if "?" not in raw:
        return raw
    path, _, query = raw.partition("?")
    query = query.split("#", 1)[0]
    kept = []
    for pair in query.split("&"):
        if not pair:
            continue
        key = unquote(pair.partition("=")[0])
        if is_sensitive(key):
            continue
        kept.append(pair)
    if not kept:
        return path
    return f"{path}?{'&'.join(kept)}"


def clean_url(raw: str, limit: int = 2000) -> str:
    return strip_query_secrets((raw or "").strip())[:limit]
