from datetime import datetime, timezone

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.fingerprint import error_fingerprint
from app.models import ErrorPerson, ErrorReport, Project


def _display_names(report: ErrorReport) -> str:
    names = [person.full_name for person in report.people if person.full_name]
    return ", ".join(names)[:255]


def _touch_person(db: Session, report: ErrorReport, external_user_id: str, name: str, now: datetime) -> bool:
    person = (
        db.query(ErrorPerson)
        .filter(ErrorPerson.report_id == report.id, ErrorPerson.external_user_id == external_user_id)
        .first()
    )
    if person:
        person.last_seen_at = now
        if name and person.full_name != name:
            person.full_name = name
            person.full_name_folded = name.casefold()
        return False

    db.add(
        ErrorPerson(
            report_id=report.id,
            external_user_id=external_user_id,
            full_name=name,
            full_name_folded=name.casefold(),
            created_at=now,
            last_seen_at=now,
        )
    )
    db.flush()
    db.refresh(report)
    return True


def _refresh_report(db: Session, report: ErrorReport, now: datetime, new_person: bool) -> ErrorReport:
    db.refresh(report)
    report.last_seen_at = now
    report.updated_at = now
    report.people_count = len(report.people)
    report.full_name = _display_names(report)
    report.full_name_folded = report.full_name.casefold()
    if new_person:
        report.is_read = False
    db.flush()
    return report


def _glue(db: Session, existing: ErrorReport, external_user_id: str, name: str, now: datetime) -> ErrorReport:
    new_person = _touch_person(db, existing, external_user_id, name, now)
    return _refresh_report(db, existing, now, new_person)


def upsert_error(
    db: Session,
    *,
    project: Project,
    external_user_id: str,
    full_name: str,
    method: str,
    path: str,
    status_code: int | None,
    page_url: str,
    request_body,
    response_body,
    request_headers,
    response_headers,
    error_message: str,
) -> tuple[ErrorReport, bool]:
    name = (full_name or "")[:255]
    fingerprint = error_fingerprint(
        project_slug=project.slug,
        method=method,
        path=path,
        status_code=status_code,
        request_body=request_body,
        response_body=response_body,
        error_message=error_message,
    )
    now = datetime.now(timezone.utc)

    existing = (
        db.query(ErrorReport)
        .filter(ErrorReport.project_id == project.id, ErrorReport.fingerprint == fingerprint)
        .with_for_update()
        .first()
    )
    if existing:
        report = _glue(db, existing, external_user_id, name, now)
        db.commit()
        db.refresh(report)
        return report, False

    report = ErrorReport(
        project_id=project.id,
        full_name=name,
        full_name_folded=name.casefold(),
        method=method,
        path=path,
        status_code=status_code,
        page_url=page_url,
        request_body=request_body,
        response_body=response_body,
        request_headers=request_headers,
        response_headers=response_headers,
        error_message=error_message,
        fingerprint=fingerprint,
        people_count=1,
        last_seen_at=now,
        created_at=now,
        updated_at=now,
    )
    db.add(report)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        existing = (
            db.query(ErrorReport)
            .filter(ErrorReport.project_id == project.id, ErrorReport.fingerprint == fingerprint)
            .with_for_update()
            .first()
        )
        report = _glue(db, existing, external_user_id, name, now)
        db.commit()
        db.refresh(report)
        return report, False

    db.add(
        ErrorPerson(
            report_id=report.id,
            external_user_id=external_user_id,
            full_name=name,
            full_name_folded=name.casefold(),
            last_seen_at=now,
            created_at=now,
        )
    )
    db.commit()
    db.refresh(report)
    return report, True
