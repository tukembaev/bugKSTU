from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from fastapi.responses import JSONResponse
from sqlalchemy import func
from sqlalchemy.orm import Session, selectinload

from app.admin_auth import clear_admin_cookie, require_admin, set_admin_cookie
from app.config import settings
from app.db import get_db
from app.make_test import make_test_data
from app.markdown import compose_cycle_markdown, reports_to_markdown
from app.models import ErrorPerson, ErrorReport, FixCycle, Project, utcnow
from app.sanitize import cap_json, clean_url, sanitize, sanitize_headers
from app.schemas import (
    BulkDeleteIn,
    CycleDetail,
    CycleListItem,
    CycleReportIn,
    ErrorDetail,
    ErrorListItem,
    EventIn,
    LoginIn,
    PersonOut,
    ProjectOut,
    ReadIn,
)
from app.throttle import allow_ingest
from app.upsert import upsert_error
from app.users import fetch_current_user

router = APIRouter()


def get_project(db: Session, slug: str) -> Project:
    project = db.query(Project).filter(Project.slug == slug).first()
    if not project:
        raise HTTPException(status_code=404, detail="Проект не найден")
    return project


def person_out(person: ErrorPerson) -> PersonOut:
    return PersonOut(
        full_name=person.full_name,
        created_at=person.created_at,
        last_seen_at=person.last_seen_at,
    )


def list_item(report: ErrorReport) -> ErrorListItem:
    return ErrorListItem(
        id=report.id,
        full_name=report.full_name,
        created_at=report.created_at,
        last_seen_at=report.last_seen_at,
        method=report.method,
        path=report.path,
        status_code=report.status_code,
        is_read=report.is_read,
        people_count=report.people_count,
        people=[person_out(person) for person in report.people],
    )


def detail_item(report: ErrorReport) -> ErrorDetail:
    base = list_item(report)
    return ErrorDetail(
        **base.model_dump(),
        page_url=report.page_url,
        request_body=report.request_body,
        response_body=report.response_body,
        request_headers=report.request_headers,
        response_headers=report.response_headers,
        error_message=report.error_message,
    )


def page_link(request: Request, page: int | None) -> str | None:
    if page is None:
        return None
    return str(request.url.include_query_params(page=page))


@router.get("/health")
def health():
    return {"ok": True}


@router.post("/v1/projects/{slug}/events")
def ingest_event(slug: str, body: EventIn, request: Request, db: Session = Depends(get_db)):
    project = get_project(db, slug)
    external_user_id, full_name = fetch_current_user(request)
    if not allow_ingest(external_user_id):
        raise HTTPException(status_code=429, detail="Слишком много отчётов. Попробуйте через минуту.")

    report, created = upsert_error(
        db,
        project=project,
        external_user_id=external_user_id,
        full_name=full_name,
        method=body.method,
        path=clean_url(body.path),
        status_code=body.status_code,
        page_url=clean_url(body.page_url or ""),
        request_body=cap_json(sanitize(body.request_body)) or {},
        response_body=cap_json(sanitize(body.response_body)),
        request_headers=cap_json(sanitize_headers(body.request_headers or {})) or {},
        response_headers=cap_json(sanitize_headers(body.response_headers or {})) or {},
        error_message=(body.error_message or "")[:2000],
    )
    code = 201 if created else 200
    return JSONResponse({"id": str(report.id)}, status_code=code)


@router.post("/v1/admin/login")
def admin_login(body: LoginIn):
    if body.login != settings.admin_login or body.password != settings.admin_password:
        raise HTTPException(status_code=401, detail="Неверный логин или пароль")
    response = JSONResponse({"login": settings.admin_login})
    set_admin_cookie(response)
    return response


@router.post("/v1/admin/logout")
def admin_logout():
    response = JSONResponse({"ok": True})
    clear_admin_cookie(response)
    return response


@router.get("/v1/admin/me")
def admin_me(login: str = Depends(require_admin)):
    return {"login": login}


@router.get("/v1/projects", response_model=list[ProjectOut])
def list_projects(db: Session = Depends(get_db), _: str = Depends(require_admin)):
    projects = db.query(Project).order_by(Project.is_test.asc(), Project.slug.asc()).all()
    result = []
    for project in projects:
        total = db.query(func.count(ErrorReport.id)).filter(ErrorReport.project_id == project.id).scalar() or 0
        unread = (
            db.query(func.count(ErrorReport.id))
            .filter(ErrorReport.project_id == project.id, ErrorReport.is_read.is_(False))
            .scalar()
            or 0
        )
        result.append(
            ProjectOut(slug=project.slug, name=project.name, is_test=project.is_test, total=total, unread=unread)
        )
    return result


@router.get("/v1/projects/{slug}/errors")
def list_errors(
    slug: str,
    request: Request,
    q: str = "",
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
    db: Session = Depends(get_db),
    _: str = Depends(require_admin),
):
    project = get_project(db, slug)
    query = db.query(ErrorReport).filter(ErrorReport.project_id == project.id)
    tokens = q.split()
    if tokens:
        people = db.query(ErrorPerson.report_id).join(ErrorReport).filter(ErrorReport.project_id == project.id)
        for token in tokens:
            people = people.filter(ErrorPerson.full_name_folded.contains(token.casefold()))
        query = query.filter(ErrorReport.id.in_(people))

    count = query.count()
    reports = (
        query.options(selectinload(ErrorReport.people))
        .order_by(ErrorReport.is_read.asc(), ErrorReport.last_seen_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    last_page = max(1, (count + page_size - 1) // page_size) if count else 1
    next_page = page + 1 if page < last_page and count else None
    previous_page = page - 1 if page > 1 else None
    return {
        "count": count,
        "next": page_link(request, next_page),
        "previous": page_link(request, previous_page),
        "results": [list_item(report).model_dump(mode="json") for report in reports],
    }


@router.get("/v1/projects/{slug}/errors/ids")
def list_error_ids(slug: str, db: Session = Depends(get_db), _: str = Depends(require_admin)):
    project = get_project(db, slug)
    ids = [str(row[0]) for row in db.query(ErrorReport.id).filter(ErrorReport.project_id == project.id).all()]
    return {"ids": ids}


@router.post("/v1/projects/{slug}/errors/bulk-delete")
def bulk_delete(
    slug: str,
    body: BulkDeleteIn,
    db: Session = Depends(get_db),
    _: str = Depends(require_admin),
):
    project = get_project(db, slug)
    deleted = (
        db.query(ErrorReport)
        .filter(ErrorReport.project_id == project.id, ErrorReport.id.in_(body.ids))
        .delete(synchronize_session=False)
    )
    db.commit()
    return {"deleted": deleted}


def get_report(db: Session, project: Project, error_id: UUID) -> ErrorReport:
    report = (
        db.query(ErrorReport)
        .options(selectinload(ErrorReport.people))
        .filter(ErrorReport.project_id == project.id, ErrorReport.id == error_id)
        .first()
    )
    if not report:
        raise HTTPException(status_code=404, detail="Ошибка не найдена")
    return report


@router.get("/v1/projects/{slug}/errors/{error_id}")
def get_error(
    slug: str,
    error_id: UUID,
    db: Session = Depends(get_db),
    _: str = Depends(require_admin),
):
    project = get_project(db, slug)
    return detail_item(get_report(db, project, error_id)).model_dump(mode="json")


@router.patch("/v1/projects/{slug}/errors/{error_id}")
def mark_read(
    slug: str,
    error_id: UUID,
    body: ReadIn,
    db: Session = Depends(get_db),
    _: str = Depends(require_admin),
):
    project = get_project(db, slug)
    report = get_report(db, project, error_id)
    if body.is_read:
        report.is_read = True
        db.commit()
    return {"id": str(report.id), "is_read": report.is_read}


@router.delete("/v1/projects/{slug}/errors/{error_id}")
def delete_error(
    slug: str,
    error_id: UUID,
    db: Session = Depends(get_db),
    _: str = Depends(require_admin),
):
    project = get_project(db, slug)
    report = get_report(db, project, error_id)
    db.delete(report)
    db.commit()
    return Response(status_code=204)


@router.post("/v1/admin/make-test")
def admin_make_test(db: Session = Depends(get_db), _: str = Depends(require_admin)):
    return make_test_data(db)


@router.delete("/v1/projects/{slug}")
def delete_project(slug: str, db: Session = Depends(get_db), _: str = Depends(require_admin)):
    project = get_project(db, slug)
    if not project.is_test:
        raise HTTPException(status_code=400, detail="Можно удалить только тестовый проект")
    db.delete(project)
    db.commit()
    return Response(status_code=204)


def cycle_filename(project: Project, cycle: FixCycle) -> str:
    stamp = cycle.created_at.strftime("%Y-%m-%d")
    return f"bug-reports-{project.slug}-{stamp}.md"


def cycle_list_item(cycle: FixCycle) -> CycleListItem:
    return CycleListItem(
        id=cycle.id,
        status=cycle.status,
        error_count=cycle.error_count,
        created_at=cycle.created_at,
        completed_at=cycle.completed_at,
        has_backend_report=bool(cycle.backend_report.strip()),
        has_frontend_report=bool(cycle.frontend_report.strip()),
    )


def cycle_detail(project: Project, cycle: FixCycle) -> CycleDetail:
    base = cycle_list_item(cycle)
    return CycleDetail(
        **base.model_dump(),
        markdown=cycle.markdown,
        backend_report=cycle.backend_report,
        frontend_report=cycle.frontend_report,
        backend_reported_at=cycle.backend_reported_at,
        frontend_reported_at=cycle.frontend_reported_at,
        filename=cycle_filename(project, cycle),
    )


def get_cycle(db: Session, project: Project, cycle_id: UUID) -> FixCycle:
    cycle = (
        db.query(FixCycle)
        .filter(FixCycle.project_id == project.id, FixCycle.id == cycle_id)
        .first()
    )
    if not cycle:
        raise HTTPException(status_code=404, detail="Цикл не найден")
    return cycle


@router.get("/v1/projects/{slug}/cycles", response_model=list[CycleListItem])
def list_cycles(slug: str, db: Session = Depends(get_db), _: str = Depends(require_admin)):
    project = get_project(db, slug)
    cycles = (
        db.query(FixCycle)
        .filter(FixCycle.project_id == project.id)
        .order_by(FixCycle.created_at.desc())
        .all()
    )
    return [cycle_list_item(cycle) for cycle in cycles]


@router.post("/v1/projects/{slug}/cycles")
def create_cycle(slug: str, db: Session = Depends(get_db), _: str = Depends(require_admin)):
    project = get_project(db, slug)
    open_cycle = (
        db.query(FixCycle)
        .filter(FixCycle.project_id == project.id, FixCycle.status == "open")
        .first()
    )
    if open_cycle:
        return JSONResponse(cycle_detail(project, open_cycle).model_dump(mode="json"), status_code=200)

    reports = (
        db.query(ErrorReport)
        .options(selectinload(ErrorReport.people))
        .filter(ErrorReport.project_id == project.id)
        .order_by(ErrorReport.is_read.asc(), ErrorReport.last_seen_at.desc())
        .all()
    )
    if not reports:
        raise HTTPException(status_code=400, detail="Ошибок пока нет")

    now = utcnow()
    markdown = reports_to_markdown(reports, project, exported_at=now)
    cycle = FixCycle(
        project_id=project.id,
        status="open",
        error_count=len(reports),
        error_ids=[str(report.id) for report in reports],
        original_markdown=markdown,
        markdown=markdown,
        created_at=now,
    )
    db.add(cycle)
    db.commit()
    db.refresh(cycle)
    return JSONResponse(cycle_detail(project, cycle).model_dump(mode="json"), status_code=201)


@router.get("/v1/projects/{slug}/cycles/{cycle_id}")
def get_cycle_detail(
    slug: str,
    cycle_id: UUID,
    db: Session = Depends(get_db),
    _: str = Depends(require_admin),
):
    project = get_project(db, slug)
    return cycle_detail(project, get_cycle(db, project, cycle_id)).model_dump(mode="json")


@router.post("/v1/projects/{slug}/cycles/{cycle_id}/reports")
def save_cycle_report(
    slug: str,
    cycle_id: UUID,
    body: CycleReportIn,
    db: Session = Depends(get_db),
    _: str = Depends(require_admin),
):
    project = get_project(db, slug)
    cycle = get_cycle(db, project, cycle_id)
    if cycle.status != "open":
        raise HTTPException(status_code=400, detail="Закрытый цикл нельзя менять")
    text = (body.text or "").strip()
    if not text:
        raise HTTPException(status_code=400, detail="Отчёт пустой")

    now = utcnow()
    if body.role == "backend":
        cycle.backend_report = text
        cycle.backend_reported_at = now
    else:
        cycle.frontend_report = text
        cycle.frontend_reported_at = now
    cycle.markdown = compose_cycle_markdown(
        cycle.original_markdown, cycle.backend_report, cycle.frontend_report
    )
    db.commit()
    db.refresh(cycle)
    return cycle_detail(project, cycle).model_dump(mode="json")


@router.post("/v1/projects/{slug}/cycles/{cycle_id}/complete")
def complete_cycle(
    slug: str,
    cycle_id: UUID,
    db: Session = Depends(get_db),
    _: str = Depends(require_admin),
):
    project = get_project(db, slug)
    cycle = get_cycle(db, project, cycle_id)
    if cycle.status != "open":
        raise HTTPException(status_code=400, detail="Цикл уже закрыт")
    if not cycle.backend_report.strip() and not cycle.frontend_report.strip():
        raise HTTPException(status_code=400, detail="Сначала сохраните хотя бы один отчёт")

    ids = []
    for raw in cycle.error_ids or []:
        try:
            ids.append(UUID(str(raw)))
        except ValueError:
            continue
    if ids:
        db.query(ErrorReport).filter(
            ErrorReport.project_id == project.id,
            ErrorReport.id.in_(ids),
        ).delete(synchronize_session=False)
    cycle.status = "completed"
    cycle.completed_at = utcnow()
    db.commit()
    db.refresh(cycle)
    return cycle_detail(project, cycle).model_dump(mode="json")
