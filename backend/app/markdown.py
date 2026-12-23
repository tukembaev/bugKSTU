import json
from datetime import datetime, timezone


def _sort_value(value):
    if isinstance(value, list):
        return [_sort_value(item) for item in value]
    if isinstance(value, dict):
        return {key: _sort_value(value[key]) for key in sorted(value)}
    return value


def _stable(value) -> str:
    try:
        return json.dumps(_sort_value(value), ensure_ascii=False, default=str)
    except TypeError:
        return str(value)


def _has_body(value) -> bool:
    if value in (None, ""):
        return False
    if isinstance(value, dict):
        return len(value) > 0
    return True


def _fence(value) -> str:
    try:
        compact = json.dumps(_sort_value(value), ensure_ascii=False, default=str)
        text = (
            json.dumps(_sort_value(value), ensure_ascii=False, indent=2, default=str)
            if len(compact) > 280
            else compact
        )
    except TypeError:
        text = str(value)
    return text.replace("```", "'''")


def _stamp(value: datetime | str) -> str:
    if isinstance(value, datetime):
        return value.strftime("%Y-%m-%d %H:%M")
    text = str(value)
    return text[:16].replace("T", " ")


def reports_to_markdown(reports, project, exported_at: datetime | None = None) -> str:
    exported_at = exported_at or datetime.now(timezone.utc)
    groups: dict[str, dict] = {}
    for report in reports:
        key = "\n".join(
            [
                report.method,
                report.path,
                str(report.status_code if report.status_code is not None else "network"),
                report.error_message or "",
                _stable(report.request_body),
                _stable(report.response_body),
            ]
        )
        names = [person.full_name.strip() for person in report.people if person.full_name.strip()]
        if not names and report.full_name:
            names.append(report.full_name)
        seen_at = report.last_seen_at or report.created_at
        existing = groups.get(key)
        if existing:
            existing["count"] += 1
            existing["people_count"] += report.people_count
            for name in names:
                if name not in existing["names"]:
                    existing["names"].append(name)
            if report.created_at < existing["first_at"]:
                existing["first_at"] = report.created_at
            if seen_at > existing["last_at"]:
                existing["last_at"] = seen_at
            if not existing["page"] and report.page_url:
                existing["page"] = report.page_url
            continue
        groups[key] = {
            "method": report.method,
            "path": report.path,
            "status": report.status_code,
            "error": report.error_message,
            "page": report.page_url,
            "request": report.request_body,
            "response": report.response_body,
            "count": 1,
            "people_count": report.people_count,
            "names": names,
            "first_at": report.created_at,
            "last_at": seen_at,
        }

    grouped = list(groups.values())
    lines = [
        f"# Bug reports: {project.name} ({project.slug})",
        "",
        "Fix every section below. Identical failures (same method, path, status, message, request and response) are merged. people is how many users hit this error.",
        "",
        f"- project: {project.name} ({project.slug})",
        f"- exported: {_stamp(exported_at)} UTC",
        f"- reports: {len(reports)}",
        f"- unique: {len(grouped)}",
        "",
    ]
    for index, group in enumerate(grouped, start=1):
        status = group["status"] if group["status"] is not None else "network"
        first_at = _stamp(group["first_at"])
        last_at = _stamp(group["last_at"])
        when = first_at if first_at == last_at else f"{first_at} — {last_at}"
        lines.append(f"## {index}. {group['method']} {group['path']}")
        lines.append(f"- status: {status}")
        lines.append(f"- people: {group['people_count']}")
        if group["names"]:
            lines.append(f"- names: {', '.join(group['names'])}")
        lines.append(f"- when: {when}")
        if group["page"]:
            lines.append(f"- page: {group['page']}")
        if group["error"]:
            lines.append(f"- error: {group['error']}")
        if _has_body(group["request"]):
            lines.extend(["", "### request", "", "```json", _fence(group["request"]), "```"])
        if _has_body(group["response"]):
            lines.extend(["", "### response", "", "```json", _fence(group["response"]), "```"])
        lines.append("")
    return "\n".join(lines)


def compose_cycle_markdown(original: str, backend_report: str, frontend_report: str) -> str:
    parts = [original.rstrip(), ""]
    if backend_report.strip():
        parts.extend(["## Отчёт бэкенда", "", backend_report.strip(), ""])
    if frontend_report.strip():
        parts.extend(["## Отчёт фронтенда", "", frontend_report.strip(), ""])
    return "\n".join(parts).rstrip() + "\n"
