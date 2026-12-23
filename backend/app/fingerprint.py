import hashlib
import json


def _canonical(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, default=str, separators=(",", ":"))


def error_fingerprint(
    *,
    project_slug,
    method,
    path,
    status_code,
    request_body,
    response_body,
    error_message,
) -> str:
    payload = {
        "project_slug": project_slug or "",
        "method": (method or "").upper(),
        "path": path or "",
        "status_code": status_code,
        "request_body": {} if request_body in (None, "") else request_body,
        "response_body": response_body,
        "error_message": error_message or "",
    }
    return hashlib.sha256(_canonical(payload).encode("utf-8")).hexdigest()
