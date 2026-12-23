import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Download,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import {
  bulkDeleteErrors,
  createCycle,
  getCycles,
  getErrorIds,
  getErrors,
  getProjects,
} from "../api/bugs";
import { errorPeopleCount, errorPeopleNames, errorWhen } from "../api/types";
import { ErrorSheet } from "../components/ErrorSheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../components/ui/alert-dialog";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Checkbox } from "../components/ui/checkbox";
import { Input } from "../components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../components/ui/table";
import { formatWhen } from "../lib/format";
import { downloadTextFile } from "../lib/markdown";
import { cn } from "../lib/utils";

export function ProjectErrorsPage() {
  const { slug = "" } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [confirmBulk, setConfirmBulk] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [selectingAll, setSelectingAll] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setSelectedIds(new Set());
    setSelectedId(null);
    setPage(1);
    setSearch("");
    setQuery("");
  }, [slug]);

  const projects = useQuery({
    queryKey: ["projects"],
    queryFn: getProjects,
  });
  const project = projects.data?.find((item) => item.slug === slug);

  const reports = useQuery({
    queryKey: ["errors", slug, query, page],
    queryFn: () => getErrors(slug, { q: query, page }),
    enabled: Boolean(slug),
  });

  const cycles = useQuery({
    queryKey: ["cycles", slug],
    queryFn: () => getCycles(slug),
    enabled: Boolean(slug),
  });
  const openCycle = cycles.data?.find((cycle) => cycle.status === "open");

  const allIds = useQuery({
    queryKey: ["errors", slug, "ids"],
    queryFn: () => getErrorIds(slug),
    enabled: Boolean(slug),
  });

  const removeSelected = useMutation({
    mutationFn: (ids: string[]) => bulkDeleteErrors(slug, ids),
    onSuccess: (_data, ids) => {
      setConfirmBulk(false);
      setSelectedIds(new Set());
      if (selectedId && ids.includes(selectedId)) setSelectedId(null);
      void queryClient.invalidateQueries({ queryKey: ["errors", slug] });
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
    onError: () => toast.error("Не удалось удалить выбранные отчёты"),
  });

  const downloadAll = async () => {
    setDownloading(true);
    try {
      const cycle = await createCycle(slug);
      downloadTextFile(cycle.filename, cycle.markdown);
      void queryClient.invalidateQueries({ queryKey: ["cycles", slug] });
      toast.success(
        openCycle
          ? "Скачан текущий цикл"
          : `Цикл создан: ${cycle.error_count} ошибок зафиксированы`
      );
      navigate(`/projects/${slug}/cycles/${cycle.id}`);
    } catch {
      toast.error("Не удалось скачать ошибки");
    } finally {
      setDownloading(false);
    }
  };

  const rows = reports.data?.results ?? [];
  const projectIds = allIds.data ?? [];
  const allSelected =
    projectIds.length > 0 && projectIds.every((id) => selectedIds.has(id));
  const someSelected = selectedIds.size > 0 && !allSelected;

  const toggleAll = async (checked: boolean) => {
    if (!checked) {
      setSelectedIds(new Set());
      return;
    }
    setSelectingAll(true);
    try {
      const ids = await getErrorIds(slug);
      setSelectedIds(new Set(ids));
    } catch {
      toast.error("Не удалось выбрать все ошибки");
    } finally {
      setSelectingAll(false);
    }
  };

  const toggleRow = (id: string, checked: boolean) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 p-4 pb-12 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            to="/"
            className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
            К проектам
          </Link>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {project?.name || slug}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Уникальные ошибки проекта
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start">
          {selectedIds.size > 0 && (
            <Button
              variant="destructive"
              size="sm"
              className="h-9 gap-2 rounded-xl text-xs font-medium"
              onClick={() => setConfirmBulk(true)}
              disabled={removeSelected.isPending}
            >
              <Trash2 className="size-3.5" />
              Удалить выбранные ({selectedIds.size})
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            className="h-9 gap-2 rounded-xl text-xs font-medium"
            onClick={() => void downloadAll()}
            disabled={downloading}
          >
            {downloading ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Download className="size-3.5" />
            )}
            {downloading
              ? "Готовим файл..."
              : openCycle
                ? "Скачать текущий цикл"
                : "Скачать ошибки"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-9 gap-2 rounded-xl text-xs font-medium"
            onClick={() => void reports.refetch()}
            disabled={reports.isFetching}
          >
            <RefreshCw
              className={cn("size-3.5", reports.isFetching && "animate-spin")}
            />
            Обновить данные
          </Button>
        </div>
      </div>

      <section className="flex flex-col gap-3">
        <div>
          <h2 className="text-lg font-semibold">Циклы исправления</h2>
          <p className="text-sm text-muted-foreground">
            Скачивание фиксирует текущие ошибки. Пока цикл открыт, новое
            скачивание отдаёт тот же снимок.
          </p>
        </div>
        <div className="overflow-hidden rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Скачан</TableHead>
                <TableHead>Ошибок</TableHead>
                <TableHead>Отчёты</TableHead>
                <TableHead>Статус</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {cycles.isLoading && (
                <TableRow>
                  <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                    <Loader2 className="mx-auto size-5 animate-spin" />
                  </TableCell>
                </TableRow>
              )}
              {!cycles.isLoading && (cycles.data?.length ?? 0) === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                    Циклов пока нет. Скачайте ошибки, чтобы зафиксировать снимок.
                  </TableCell>
                </TableRow>
              )}
              {cycles.data?.map((cycle) => (
                <TableRow
                  key={cycle.id}
                  className="cursor-pointer"
                  onClick={() => navigate(`/projects/${slug}/cycles/${cycle.id}`)}
                >
                  <TableCell>{formatWhen(cycle.created_at)}</TableCell>
                  <TableCell>{cycle.error_count}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    бэкенд: {cycle.has_backend_report ? "есть" : "нет"} · фронт:{" "}
                    {cycle.has_frontend_report ? "есть" : "нет"}
                  </TableCell>
                  <TableCell>
                    <Badge variant={cycle.status === "open" ? "default" : "secondary"}>
                      {cycle.status === "open" ? "Открыт" : "Завершён"}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </section>

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Поиск по ФИО"
          className="pl-9"
        />
      </div>

      {reports.isError && (
        <p className="text-sm text-destructive">Не удалось загрузить отчёты</p>
      )}

      <div className="overflow-hidden rounded-xl border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <div className="flex items-center gap-2">
                  <Checkbox
                    checked={
                      allSelected ? true : someSelected ? "indeterminate" : false
                    }
                    onCheckedChange={(value) => void toggleAll(value === true)}
                    disabled={selectingAll || projectIds.length === 0}
                    aria-label="Выбрать все"
                  />
                  <span className="sr-only">Выбрать все</span>
                </div>
              </TableHead>
              <TableHead>ФИО</TableHead>
              <TableHead>Людей</TableHead>
              <TableHead>Дата</TableHead>
              <TableHead>Метод</TableHead>
              <TableHead>Адрес</TableHead>
              <TableHead>Код</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {reports.isLoading && (
              <TableRow>
                <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">
                  <Loader2 className="mx-auto size-5 animate-spin" />
                </TableCell>
              </TableRow>
            )}
            {!reports.isLoading && rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">
                  Ошибок пока нет
                </TableCell>
              </TableRow>
            )}
            {rows.map((row) => (
              <TableRow
                key={row.id}
                className="cursor-pointer"
                onClick={() => setSelectedId(row.id)}
              >
                <TableCell onClick={(event) => event.stopPropagation()}>
                  <Checkbox
                    checked={selectedIds.has(row.id)}
                    onCheckedChange={(value) => toggleRow(row.id, value === true)}
                    aria-label="Выбрать"
                  />
                </TableCell>
                <TableCell className={cn("max-w-[280px]", !row.is_read && "font-semibold")}>
                  <span className="inline-flex items-center gap-2">
                    {!row.is_read && (
                      <span className="size-2 shrink-0 rounded-full bg-primary" aria-hidden />
                    )}
                    <span className="truncate" title={errorPeopleNames(row) || undefined}>
                      {errorPeopleNames(row) || "—"}
                    </span>
                  </span>
                </TableCell>
                <TableCell>{errorPeopleCount(row)}</TableCell>
                <TableCell className="whitespace-nowrap">
                  {formatWhen(errorWhen(row))}
                </TableCell>
                <TableCell>
                  <Badge variant="outline">{row.method}</Badge>
                </TableCell>
                <TableCell className="max-w-[280px] truncate" title={row.path}>
                  {row.path}
                </TableCell>
                <TableCell>{row.status_code ?? "Сеть"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {(reports.data?.previous || reports.data?.next || page > 1) && (
        <div className="flex items-center justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={!reports.data?.previous && page <= 1}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
          >
            Назад
          </Button>
          <span className="text-sm text-muted-foreground">Стр. {page}</span>
          <Button
            variant="outline"
            size="sm"
            disabled={!reports.data?.next}
            onClick={() => setPage((current) => current + 1)}
          >
            Дальше
          </Button>
        </div>
      )}

      <ErrorSheet slug={slug} id={selectedId} onClose={() => setSelectedId(null)} />

      <AlertDialog open={confirmBulk} onOpenChange={setConfirmBulk}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Удалить выбранные отчёты?</AlertDialogTitle>
            <AlertDialogDescription>
              Выбранные записи исчезнут из таблицы.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Отмена</AlertDialogCancel>
            <AlertDialogAction
              disabled={removeSelected.isPending || selectedIds.size === 0}
              onClick={(event) => {
                event.preventDefault();
                removeSelected.mutate([...selectedIds]);
              }}
            >
              Удалить ({selectedIds.size})
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
