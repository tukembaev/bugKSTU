export interface AdminMe {
  login: string;
}

export interface Project {
  slug: string;
  name: string;
  is_test: boolean;
  total: number;
  unread: number;
}

export interface ErrorPerson {
  full_name: string;
  created_at: string;
  last_seen_at: string;
}

export interface ErrorListItem {
  id: string;
  full_name: string;
  created_at: string;
  last_seen_at: string;
  method: string;
  path: string;
  status_code: number | null;
  is_read: boolean;
  people_count: number;
  people: ErrorPerson[];
}

export interface ErrorDetail extends ErrorListItem {
  page_url: string;
  request_body: unknown;
  response_body: unknown;
  request_headers: unknown;
  response_headers: unknown;
  error_message: string;
  headers?: unknown;
}

export interface ErrorPage {
  count: number;
  next: string | null;
  previous: string | null;
  results: ErrorListItem[];
}

export interface ErrorIds {
  ids: Array<string | number>;
}

export function errorPeopleNames(report: ErrorListItem): string {
  const names = (report.people ?? [])
    .map((person) => person.full_name)
    .filter(Boolean);
  if (names.length > 0) return names.join(", ");
  return report.full_name || "";
}

export function errorPeopleCount(report: ErrorListItem): number {
  if (typeof report.people_count === "number" && report.people_count > 0) {
    return report.people_count;
  }
  if (report.people && report.people.length > 0) return report.people.length;
  return report.full_name ? 1 : 0;
}

export function errorWhen(report: ErrorListItem): string {
  return report.last_seen_at || report.created_at;
}

export function asId(id: string | number): string {
  return String(id);
}

export interface FixCycleListItem {
  id: string;
  status: "open" | "completed" | string;
  error_count: number;
  created_at: string;
  completed_at: string | null;
  has_backend_report: boolean;
  has_frontend_report: boolean;
}

export interface FixCycleDetail extends FixCycleListItem {
  markdown: string;
  backend_report: string;
  frontend_report: string;
  backend_reported_at: string | null;
  frontend_reported_at: string | null;
  filename: string;
}
