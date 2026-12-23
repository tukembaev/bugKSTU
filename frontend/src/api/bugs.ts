import { api } from "./client";
import type {
  AdminMe,
  ErrorDetail,
  ErrorIds,
  ErrorListItem,
  ErrorPage,
  FixCycleDetail,
  FixCycleListItem,
  Project,
} from "./types";
import { asId } from "./types";

export async function login(loginName: string, password: string) {
  await api.post("/bugs/v1/admin/login", { login: loginName, password });
}

export async function logout() {
  await api.post("/bugs/v1/admin/logout");
}

export async function getMe(): Promise<AdminMe> {
  const response = await api.get<AdminMe>("/bugs/v1/admin/me");
  return response.data;
}

export async function getProjects(): Promise<Project[]> {
  const response = await api.get<Project[]>("/bugs/v1/projects");
  return response.data;
}

export async function makeTest() {
  await api.post("/bugs/v1/admin/make-test");
}

export async function deleteProject(slug: string) {
  await api.delete(`/bugs/v1/projects/${encodeURIComponent(slug)}`);
}

export async function getErrors(
  slug: string,
  params: { q?: string; page?: number }
): Promise<ErrorPage> {
  const response = await api.get<ErrorPage>(
    `/bugs/v1/projects/${encodeURIComponent(slug)}/errors`,
    {
      params: {
        q: params.q || undefined,
        page: params.page ?? 1,
      },
    }
  );
  return {
    ...response.data,
    results: response.data.results.map(normalizeListItem),
  };
}

export async function getErrorIds(slug: string): Promise<string[]> {
  const response = await api.get<ErrorIds>(
    `/bugs/v1/projects/${encodeURIComponent(slug)}/errors/ids`
  );
  return (response.data.ids ?? []).map(asId);
}

export async function getError(slug: string, id: string): Promise<ErrorDetail> {
  const response = await api.get<ErrorDetail>(
    `/bugs/v1/projects/${encodeURIComponent(slug)}/errors/${encodeURIComponent(id)}`
  );
  return normalizeDetail(response.data);
}

export async function markErrorRead(slug: string, id: string) {
  await api.patch(
    `/bugs/v1/projects/${encodeURIComponent(slug)}/errors/${encodeURIComponent(id)}`,
    { is_read: true }
  );
}

export async function deleteError(slug: string, id: string) {
  await api.delete(
    `/bugs/v1/projects/${encodeURIComponent(slug)}/errors/${encodeURIComponent(id)}`
  );
}

export async function bulkDeleteErrors(slug: string, ids: string[]) {
  await api.post(
    `/bugs/v1/projects/${encodeURIComponent(slug)}/errors/bulk-delete`,
    { ids }
  );
}

function normalizeCycle<T extends FixCycleListItem>(cycle: T): T {
  return { ...cycle, id: asId(cycle.id) };
}

export async function getCycles(slug: string): Promise<FixCycleListItem[]> {
  const response = await api.get<FixCycleListItem[]>(
    `/bugs/v1/projects/${encodeURIComponent(slug)}/cycles`
  );
  return response.data.map(normalizeCycle);
}

export async function createCycle(slug: string): Promise<FixCycleDetail> {
  const response = await api.post<FixCycleDetail>(
    `/bugs/v1/projects/${encodeURIComponent(slug)}/cycles`
  );
  return normalizeCycle(response.data);
}

export async function getCycle(slug: string, id: string): Promise<FixCycleDetail> {
  const response = await api.get<FixCycleDetail>(
    `/bugs/v1/projects/${encodeURIComponent(slug)}/cycles/${encodeURIComponent(id)}`
  );
  return normalizeCycle(response.data);
}

export async function saveCycleReport(
  slug: string,
  id: string,
  role: "backend" | "frontend",
  text: string
): Promise<FixCycleDetail> {
  const response = await api.post<FixCycleDetail>(
    `/bugs/v1/projects/${encodeURIComponent(slug)}/cycles/${encodeURIComponent(id)}/reports`,
    { role, text }
  );
  return normalizeCycle(response.data);
}

export async function completeCycle(slug: string, id: string): Promise<FixCycleDetail> {
  const response = await api.post<FixCycleDetail>(
    `/bugs/v1/projects/${encodeURIComponent(slug)}/cycles/${encodeURIComponent(id)}/complete`
  );
  return normalizeCycle(response.data);
}

async function mapPool<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let index = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (index < items.length) {
      const current = index;
      index += 1;
      results[current] = await fn(items[current]);
    }
  });
  await Promise.all(workers);
  return results;
}

export async function getAllProjectErrorDetails(slug: string): Promise<ErrorDetail[]> {
  const list: ErrorListItem[] = [];
  for (let page = 1; page <= 500; page += 1) {
    const data = await getErrors(slug, { page });
    list.push(...data.results);
    if (!data.next || data.results.length === 0) break;
  }

  return mapPool(list, 6, async (item) => {
    try {
      return await getError(slug, item.id);
    } catch {
      return {
        ...item,
        page_url: "",
        request_body: null,
        response_body: null,
        request_headers: {},
        response_headers: {},
        error_message: "",
      };
    }
  });
}

function normalizeListItem(item: ErrorListItem): ErrorListItem {
  return {
    ...item,
    id: asId(item.id),
    people: item.people ?? [],
    people_count: item.people_count ?? item.people?.length ?? 0,
  };
}

function normalizeDetail(item: ErrorDetail): ErrorDetail {
  return {
    ...normalizeListItem(item),
    page_url: item.page_url ?? "",
    request_body: item.request_body,
    response_body: item.response_body,
    request_headers: item.request_headers ?? item.headers ?? {},
    response_headers: item.response_headers ?? {},
    error_message: item.error_message ?? "",
    headers: item.headers,
  };
}
