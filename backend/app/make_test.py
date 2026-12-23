from sqlalchemy.orm import Session

from app.models import ErrorReport, FixCycle
from app.sanitize import cap_json, clean_url, sanitize, sanitize_headers
from app.seed import ensure_test_project
from app.upsert import upsert_error

PERSON_A = ("00000000-0000-0000-0000-000000000001", "Асаналиев Асан Асанович")
PERSON_B = ("00000000-0000-0000-0000-000000000002", "Беков Бек")
UNIQUE_PEOPLE = {
    "test1": ("00000000-0000-0000-0000-000000000011", "Тестов Тест Тестович"),
    "test2": ("00000000-0000-0000-0000-000000000022", "Пробин Проб Пробович"),
}

PAYLOAD_A = {"course_id": "A", "link_id": "L1"}
PAYLOAD_C = {"course_id": "B", "link_id": "L2"}
RESPONSE_CLOSED = {"error": "Курс закрыт"}
RESPONSE_EXPIRED = {"error": "Ссылка устарела"}


def _write(db: Session, project, user, payload, response, message: str) -> None:
    user_id, full_name = user
    upsert_error(
        db,
        project=project,
        external_user_id=user_id,
        full_name=full_name,
        method="POST",
        path=clean_url("/api/v1/users/registration-course/"),
        status_code=400,
        page_url=clean_url("http://localhost/invite/demo"),
        request_body=cap_json(sanitize(payload)) or {},
        response_body=cap_json(sanitize(response)),
        request_headers=cap_json(sanitize_headers({"Content-Type": "application/json"})) or {},
        response_headers=cap_json(sanitize_headers({"Content-Type": "application/json"})) or {},
        error_message=message[:2000],
    )


def _fill_project(db: Session, slug: str) -> None:
    project = ensure_test_project(db, slug)
    db.query(ErrorReport).filter(ErrorReport.project_id == project.id).delete()
    db.query(FixCycle).filter(FixCycle.project_id == project.id).delete()
    db.commit()
    db.refresh(project)

    unique_person = UNIQUE_PEOPLE[slug]
    for _ in range(3):
        _write(db, project, PERSON_A, PAYLOAD_A, RESPONSE_CLOSED, "Курс закрыт")
    _write(db, project, PERSON_B, PAYLOAD_A, RESPONSE_CLOSED, "Курс закрыт")
    _write(db, project, unique_person, PAYLOAD_C, RESPONSE_CLOSED, "Курс закрыт")
    _write(db, project, PERSON_A, PAYLOAD_A, RESPONSE_EXPIRED, "Ссылка устарела")


def make_test_data(db: Session) -> dict:
    _fill_project(db, "test1")
    _fill_project(db, "test2")
    return {"ok": True, "projects": ["test1", "test2"]}
