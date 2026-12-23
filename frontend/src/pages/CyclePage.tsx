import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Download, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { completeCycle, getCycle, getProjects, saveCycleReport } from "../api/bugs";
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
import { formatWhen } from "../lib/format";
import { downloadTextFile } from "../lib/markdown";

export function CyclePage() {
  const { slug = "", cycleId = "" } = useParams();
  const queryClient = useQueryClient();
  const [backendText, setBackendText] = useState("");
  const [frontendText, setFrontendText] = useState("");
  const [confirmComplete, setConfirmComplete] = useState(false);

  const projects = useQuery({ queryKey: ["projects"], queryFn: getProjects });
  const project = projects.data?.find((item) => item.slug === slug);
  const cycle = useQuery({
    queryKey: ["cycle", slug, cycleId],
    queryFn: () => getCycle(slug, cycleId),
    enabled: Boolean(slug && cycleId),
  });

  useEffect(() => {
    if (!cycle.data) return;
    setBackendText(cycle.data.backend_report);
    setFrontendText(cycle.data.frontend_report);
  }, [cycle.data]);

  const saveReport = useMutation({
    mutationFn: ({ role, text }: { role: "backend" | "frontend"; text: string }) =>
      saveCycleReport(slug, cycleId, role, text),
    onSuccess: (data) => {
      queryClient.setQueryData(["cycle", slug, cycleId], data);
      void queryClient.invalidateQueries({ queryKey: ["cycles", slug] });
      toast.success("Отчёт сохранён, Markdown обновлён");
    },
    onError: () => toast.error("Не удалось сохранить отчёт"),
  });

  const finish = useMutation({
    mutationFn: () => completeCycle(slug, cycleId),
    onSuccess: (data) => {
      setConfirmComplete(false);
      queryClient.setQueryData(["cycle", slug, cycleId], data);
      void queryClient.invalidateQueries({ queryKey: ["cycles", slug] });
      void queryClient.invalidateQueries({ queryKey: ["errors", slug] });
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      toast.success("Цикл закрыт, ошибки снимка удалены");
    },
    onError: () => toast.error("Не удалось закрыть цикл"),
  });

  if (cycle.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (cycle.isError || !cycle.data) {
    return (
      <div className="mx-auto max-w-3xl p-6">
        <p className="text-sm text-destructive">Не удалось загрузить цикл</p>
        <Link to={`/projects/${slug}`} className="mt-3 inline-block text-sm underline">
          Назад к проекту
        </Link>
      </div>
    );
  }

  const data = cycle.data;
  const open = data.status === "open";
  const canComplete = open && (data.has_backend_report || data.has_frontend_report);

  return (
    <div className="mx-auto flex min-h-screen max-w-4xl flex-col gap-6 p-4 pb-12 sm:p-6">
      <div>
        <Link
          to={`/projects/${slug}`}
          className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          К ошибкам проекта
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold tracking-tight">
            Цикл исправления · {project?.name || slug}
          </h1>
          <Badge variant={open ? "default" : "secondary"}>
            {open ? "Открыт" : "Завершён"}
          </Badge>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Скачан {formatWhen(data.created_at)} · ошибок в снимке: {data.error_count}
          {data.completed_at ? ` · закрыт ${formatWhen(data.completed_at)}` : ""}
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          className="gap-2"
          onClick={() => downloadTextFile(data.filename, data.markdown)}
        >
          <Download className="size-4" />
          Скачать текущий MD
        </Button>
      </div>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium">Markdown цикла</h2>
        <pre className="max-h-[420px] overflow-auto rounded-xl border bg-muted p-4 text-xs leading-relaxed whitespace-pre-wrap">
          {data.markdown}
        </pre>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <ReportBox
          title="Отчёт бэкенда"
          value={backendText}
          savedAt={data.backend_reported_at}
          disabled={!open || saveReport.isPending}
          onChange={setBackendText}
          onSave={() => saveReport.mutate({ role: "backend", text: backendText })}
        />
        <ReportBox
          title="Отчёт фронтенда"
          value={frontendText}
          savedAt={data.frontend_reported_at}
          disabled={!open || saveReport.isPending}
          onChange={setFrontendText}
          onSave={() => saveReport.mutate({ role: "frontend", text: frontendText })}
        />
      </section>

      {open && (
        <div className="flex flex-col gap-2 rounded-xl border p-4">
          <p className="text-sm text-muted-foreground">
            Когда второй разработчик прогнал обновлённый MD через своего агента,
            закройте цикл. Ошибки этого снимка удалятся из базы. Новые ошибки,
            пришедшие после скачивания, останутся.
          </p>
          <Button
            variant="destructive"
            className="self-start"
            disabled={!canComplete || finish.isPending}
            onClick={() => setConfirmComplete(true)}
          >
            Завершить цикл
          </Button>
        </div>
      )}

      <AlertDialog open={confirmComplete} onOpenChange={setConfirmComplete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Завершить цикл?</AlertDialogTitle>
            <AlertDialogDescription>
              {data.error_count} ошибок этого снимка будут удалены из базы.
              Сам цикл и Markdown останутся в истории.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Отмена</AlertDialogCancel>
            <AlertDialogAction
              disabled={finish.isPending}
              onClick={(event) => {
                event.preventDefault();
                finish.mutate();
              }}
            >
              Завершить и удалить ошибки
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function ReportBox({
  title,
  value,
  savedAt,
  disabled,
  onChange,
  onSave,
}: {
  title: string;
  value: string;
  savedAt: string | null;
  disabled: boolean;
  onChange: (value: string) => void;
  onSave: () => void;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-medium">{title}</h2>
        {savedAt && (
          <span className="text-xs text-muted-foreground">{formatWhen(savedAt)}</span>
        )}
      </div>
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        placeholder="Вставьте отчёт ИИ-агента"
        className="min-h-40 w-full rounded-md border bg-transparent px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] disabled:opacity-50"
      />
      <Button
        size="sm"
        className="self-start"
        disabled={disabled || !value.trim()}
        onClick={onSave}
      >
        Сохранить отчёт
      </Button>
    </div>
  );
}
