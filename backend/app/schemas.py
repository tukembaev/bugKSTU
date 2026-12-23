from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

WRITE_METHODS = ("POST", "PUT", "PATCH", "DELETE")


class EventIn(BaseModel):
    model_config = ConfigDict(extra="ignore")

    method: str = Field(max_length=10)
    path: str = Field(max_length=2000)
    status_code: int | None = Field(default=None, ge=100, le=599)
    page_url: str = Field(default="", max_length=2000)
    request_body: Any = None
    response_body: Any = None
    request_headers: Any = None
    response_headers: Any = None
    error_message: str = Field(default="", max_length=2000)

    @field_validator("method")
    @classmethod
    def method_write_only(cls, value: str) -> str:
        method = str(value).upper()
        if method not in WRITE_METHODS:
            raise ValueError("Допустимы только POST, PUT, PATCH и DELETE")
        return method

    @field_validator("request_headers", "response_headers")
    @classmethod
    def headers_object(cls, value):
        if value in (None, ""):
            return {}
        if not isinstance(value, dict):
            raise ValueError("Ожидается объект")
        return value


class LoginIn(BaseModel):
    login: str
    password: str


class ReadIn(BaseModel):
    is_read: bool


class BulkDeleteIn(BaseModel):
    ids: list[UUID]


class PersonOut(BaseModel):
    full_name: str
    created_at: datetime
    last_seen_at: datetime


class ErrorListItem(BaseModel):
    id: UUID
    full_name: str
    created_at: datetime
    last_seen_at: datetime
    method: str
    path: str
    status_code: int | None
    is_read: bool
    people_count: int
    people: list[PersonOut]


class ErrorDetail(ErrorListItem):
    page_url: str
    request_body: Any
    response_body: Any
    request_headers: Any
    response_headers: Any
    error_message: str


class ProjectOut(BaseModel):
    slug: str
    name: str
    is_test: bool
    total: int
    unread: int


class CycleReportIn(BaseModel):
    role: str
    text: str = ""

    @field_validator("role")
    @classmethod
    def role_known(cls, value: str) -> str:
        role = str(value).strip().lower()
        if role not in ("backend", "frontend"):
            raise ValueError("role должен быть backend или frontend")
        return role


class CycleListItem(BaseModel):
    id: UUID
    status: str
    error_count: int
    created_at: datetime
    completed_at: datetime | None
    has_backend_report: bool
    has_frontend_report: bool


class CycleDetail(CycleListItem):
    markdown: str
    backend_report: str
    frontend_report: str
    backend_reported_at: datetime | None
    frontend_reported_at: datetime | None
    filename: str
