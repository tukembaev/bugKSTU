import threading
import time

RATE_LIMIT = 30
RATE_WINDOW_SECONDS = 60

_lock = threading.Lock()
_hits: dict[str, list[float]] = {}


def allow_ingest(external_user_id: str) -> bool:
    now = time.time()
    key = str(external_user_id)
    with _lock:
        window = [stamp for stamp in _hits.get(key, []) if now - stamp < RATE_WINDOW_SECONDS]
        if len(window) >= RATE_LIMIT:
            _hits[key] = window
            return False
        window.append(now)
        _hits[key] = window
        return True
