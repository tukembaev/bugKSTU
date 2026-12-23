from sqlalchemy.orm import Session

from app.models import Project

SEED_PROJECTS = [
    ("unet", "Unet", "https://unet.kstu.kg", False),
    ("uadmin", "Uadmin", "https://uadmin.kstu.kg", False),
    ("uportal", "Uportal", "https://uportal.kstu.kg", False),
    ("dom", "Dom", "https://dom.kstu.kg", False),
    ("qr", "QR", "https://qr.kstu.kg", False),
    ("abiturient", "Abiturient", "https://abiturient.kstu.kg", False),
    ("test1", "Test1", "http://localhost", True),
    ("test2", "Test2", "http://localhost", True),
]

TEST_PROJECTS = {
    "test1": ("Test1", "http://localhost"),
    "test2": ("Test2", "http://localhost"),
}


def seed_if_empty(db: Session) -> None:
    if db.query(Project).count() > 0:
        return
    for slug, name, origin, is_test in SEED_PROJECTS:
        db.add(Project(slug=slug, name=name, origin=origin, is_test=is_test))
    db.commit()


def ensure_test_project(db: Session, slug: str) -> Project:
    project = db.query(Project).filter(Project.slug == slug).first()
    if project:
        return project
    name, origin = TEST_PROJECTS[slug]
    project = Project(slug=slug, name=name, origin=origin, is_test=True)
    db.add(project)
    db.commit()
    db.refresh(project)
    return project
