import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { deleteError, getError, markErrorRead } from "../api/bugs";
import type { ErrorDetail } from "../api/types";
import { errorPeopleCount, errorPeopleNames, errorWhen } from "../api/types";
import { formatWhen, isTruncated, pretty } from "../lib/format";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "./ui/alert-dialog";
import { Button } from "./ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "./ui/sheet";

function JsonBlock({ title, value }: { title: string; value: unknown }) {
  return (
    <section className="flex flex-col gap-1.5">
      <h3 className="text-sm font-medium">{title}</h3>
      {isTruncated(value) && (
        <p className="text-xs text-muted-foreground">
          Тело обрезано, показаны первые 32 КБ
        </p>
      )}
      <pre className="max-h-64 overflow-auto rounded-lg bg-muted p-3 text-xs leading-relaxed break-all whitespace-pre-wrap">
        {pretty(value)}
      </pre>
    </section>
  );
}

function headerBlocks(detail: ErrorDetail) {
  if (detail.request_headers != null || detail.response_headers != null) {
    return [
      { title: "Заголовки запроса", value: detail.request_headers },
      { title: "Заголовки ответа", value: detail.response_headers },
    ];
  }
  return [{ title: "Заголовки", value: detail.headers }];
}

export function ErrorSheet({
  slug,
  id,
  onClose,
}: {
  slug: string;
  id: string | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const markedId = useRef<string | null>(null);

  const detailQuery = useQuery({
    queryKey: ["errors", slug, "detail", id],
    queryFn: () => getError(slug, id as string),
    enabled: Boolean(id),
  });

  const markRead = useMutation({
    mutationFn: (reportId: string) => markErrorRead(slug, reportId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["errors", slug] });
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
    onError: (_error, reportId) => {
      if (markedId.current === reportId) markedId.current = null;
    },
  });

  const remove = useMutation({
    mutationFn: (reportId: string) => deleteError(slug, reportId),
    onSuccess: () => {
      setConfirmDelete(false);
      onClose();
      void queryClient.invalidateQueries({ queryKey: ["errors", slug] });
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
    onError: () => {
      setConfirmDelete(false);
    },
  });

  const detail = detailQuery.data;
  const { mutate: markAsRead } = markRead;

  useEffect(() => {
    if (!id || !detail || detail.id !== id || detail.is_read) return;
    if (markedId.current === detail.id) return;
    markedId.current = detail.id;
    markAsRead(detail.id);
  }, [id, detail, markAsRead]);

  return (
    <>
      <Sheet open={Boolean(id)} onOpenChange={(open) => !open && onClose()}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
          <SheetHeader>
            <SheetTitle>
              {detail ? errorPeopleNames(detail) || "Ошибки" : "Ошибки"}
            </SheetTitle>
            <SheetDescription>
              {detail ? `${detail.method} ${detail.path}` : "Загрузка"}
            </SheetDescription>
          </SheetHeader>

          {detailQuery.isLoading && (
            <div className="flex justify-center py-10">
              <Loader2 className="size-6 animate-spin text-muted-foreground" />
            </div>
          )}

          {detailQuery.isError && (
            <p className="px-4 text-sm text-destructive">
              Не удалось загрузить отчёт
            </p>
          )}

          {detail && <ReportBody detail={detail} />}

          {detail && (
            <div className="mt-auto p-4">
              <Button
                variant="destructive"
                className="w-full"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 className="size-4" />
                Удалить
              </Button>
            </div>
          )}
        </SheetContent>
      </Sheet>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Удалить отчёт?</AlertDialogTitle>
            <AlertDialogDescription>
              Запись исчезнет из таблицы.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Отмена</AlertDialogCancel>
            <AlertDialogAction
              disabled={remove.isPending || !id}
              onClick={(event) => {
                event.preventDefault();
                if (id) remove.mutate(id);
              }}
            >
              Удалить
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function ReportBody({ detail }: { detail: ErrorDetail }) {
  return (
    <div className="flex flex-col gap-4 px-4 pb-2">
      <dl className="grid grid-cols-2 gap-2 text-sm">
        <div>
          <dt className="text-muted-foreground">Первый раз</dt>
          <dd>{formatWhen(detail.created_at)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Последний раз</dt>
          <dd>{formatWhen(errorWhen(detail))}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Код</dt>
          <dd>{detail.status_code ?? "Сеть"}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Людей</dt>
          <dd>{errorPeopleCount(detail)}</dd>
        </div>
      </dl>
      <div className="text-sm">
        <p className="text-muted-foreground">Кто столкнулся</p>
        {(detail.people ?? []).length > 0 ? (
          <ul className="mt-1 flex flex-col gap-1">
            {(detail.people ?? []).map((person) => (
              <li key={`${person.full_name}-${person.created_at}`}>
                {person.full_name || "—"}
                <span className="text-muted-foreground">
                  {" "}
                  · {formatWhen(person.last_seen_at)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p>{detail.full_name || "—"}</p>
        )}
      </div>
      {detail.page_url && (
        <div className="text-sm">
          <p className="text-muted-foreground">Страница</p>
          <p className="break-all">{detail.page_url}</p>
        </div>
      )}
      {detail.error_message && (
        <div className="text-sm">
          <p className="text-muted-foreground">Сообщение об ошибке</p>
          <p className="break-all">{detail.error_message}</p>
        </div>
      )}
      <JsonBlock title="Payload" value={detail.request_body} />
      <JsonBlock title="Response" value={detail.response_body} />
      {headerBlocks(detail).map((block) => (
        <JsonBlock key={block.title} title={block.title} value={block.value} />
      ))}
    </div>
  );
}
