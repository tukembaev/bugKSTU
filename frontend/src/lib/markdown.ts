import type { ErrorDetail } from "../api/types";
import { errorPeopleCount } from "../api/types";

interface BugGroup {
  method: string;
  path: string;
  status: number | null;
  error: string;
  page: string;
  request: unknown;
  response: unknown;
  count: number;
  peopleCount: number;
  names: string[];
  firstAt: string;
  lastAt: string;
}

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortValue);
  if (value && typeof value === "object") {
    const source = value as Record<string, unknown>;
    return Object.keys(source)
      .sort()
      .reduce<Record<string, unknown>>((acc, key) => {
        acc[key] = sortValue(source[key]);
        return acc;
      }, {});
  }
  return value;
}

function stable(value: unknown): string {
  try {
    return JSON.stringify(sortValue(value));
  } catch {
    return String(value);
  }
}

function hasBody(value: unknown): boolean {
  if (value == null || value === "") return false;
  if (typeof value === "object" && !Array.isArray(value)) {
    return Object.keys(value as Record<string, unknown>).length > 0;
  }
  return true;
}

function fence(value: unknown): string {
  let text: string;
  try {
    const compact = JSON.stringify(sortValue(value));
    text = compact.length > 280 ? JSON.stringify(sortValue(value), null, 2) : compact;
  } catch {
    text = String(value);
  }
  return text.split("```").join("'''");
}

function stamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toISOString().slice(0, 16).replace("T", " ");
}

function groupReports(reports: ErrorDetail[]): BugGroup[] {
  const groups = new Map<string, BugGroup>();
  for (const report of reports) {
    const key = [
      report.method,
      report.path,
      report.status_code ?? "network",
      report.error_message,
      stable(report.request_body),
      stable(report.response_body),
    ].join("\n");
    const names = (report.people ?? [])
      .map((person) => person.full_name.trim())
      .filter(Boolean);
    if (names.length === 0 && report.full_name) names.push(report.full_name);
    const seenAt = report.last_seen_at || report.created_at;
    const existing = groups.get(key);
    if (existing) {
      existing.count += 1;
      existing.peopleCount += errorPeopleCount(report);
      names.forEach((name) => {
        if (!existing.names.includes(name)) existing.names.push(name);
      });
      if (report.created_at < existing.firstAt) existing.firstAt = report.created_at;
      if (seenAt > existing.lastAt) existing.lastAt = seenAt;
      if (!existing.page && report.page_url) existing.page = report.page_url;
      continue;
    }
    groups.set(key, {
      method: report.method,
      path: report.path,
      status: report.status_code,
      error: report.error_message,
      page: report.page_url,
      request: report.request_body,
      response: report.response_body,
      count: 1,
      peopleCount: errorPeopleCount(report),
      names,
      firstAt: report.created_at,
      lastAt: seenAt,
    });
  }
  return [...groups.values()];
}

export function projectErrorsToMarkdown(
  reports: ErrorDetail[],
  project: { slug: string; name: string },
  exportedAt = new Date()
): string {
  const groups = groupReports(reports);
  const lines: string[] = [
    `# Bug reports: ${project.name} (${project.slug})`,
    "",
    "Fix every section below. Identical failures (same method, path, status, message, request and response) are merged. people is how many users hit this error.",
    "",
    `- project: ${project.name} (${project.slug})`,
    `- exported: ${exportedAt.toISOString().slice(0, 16).replace("T", " ")} UTC`,
    `- reports: ${reports.length}`,
    `- unique: ${groups.length}`,
    "",
  ];

  groups.forEach((group, index) => {
    const status = group.status ?? "network";
    const when =
      group.firstAt === group.lastAt
        ? stamp(group.firstAt)
        : `${stamp(group.firstAt)} — ${stamp(group.lastAt)}`;
    lines.push(`## ${index + 1}. ${group.method} ${group.path}`);
    lines.push(`- status: ${status}`);
    lines.push(`- people: ${group.peopleCount}`);
    if (group.names.length > 0) lines.push(`- names: ${group.names.join(", ")}`);
    lines.push(`- when: ${when}`);
    if (group.page) lines.push(`- page: ${group.page}`);
    if (group.error) lines.push(`- error: ${group.error}`);
    if (hasBody(group.request)) {
      lines.push("", "### request", "", "```json", fence(group.request), "```");
    }
    if (hasBody(group.response)) {
      lines.push("", "### response", "", "```json", fence(group.response), "```");
    }
    lines.push("");
  });

  return lines.join("\n");
}

export function downloadTextFile(filename: string, contents: string) {
  const blob = new Blob([contents], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
