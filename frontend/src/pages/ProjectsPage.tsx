import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bug, FlaskConical, Loader2, LogOut, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { deleteProject, getProjects, logout, makeTest } from "../api/bugs";
import type { Project } from "../api/types";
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
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../components/ui/card";

export function ProjectsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [deleteSlug, setDeleteSlug] = useState<string | null>(null);

  const projects = useQuery({
    queryKey: ["projects"],
    queryFn: getProjects,
  });

  const makeTestMutation = useMutation({
    mutationFn: makeTest,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      toast.success("Тестовые проекты обновлены");
    },
    onError: () => toast.error("Не удалось создать тестовые проекты"),
  });

  const logoutMutation = useMutation({
    mutationFn: logout,
    onSuccess: async () => {
      queryClient.clear();
      navigate("/login", { replace: true });
    },
    onError: () => toast.error("Не удалось выйти"),
  });

  const removeProject = useMutation({
    mutationFn: deleteProject,
    onSuccess: () => {
      setDeleteSlug(null);
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
    onError: () => toast.error("Не удалось удалить проект"),
  });

  const deleting = projects.data?.find((project) => project.slug === deleteSlug);

  return (
    <div className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 p-4 pb-12 sm:p-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <div className="rounded-xl bg-primary/10 p-2 text-primary">
            <Bug className="size-6 sm:size-7" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Ошибки проектов
            </h1>
            <p className="text-sm text-muted-foreground">
              Сводка по сервисам, которые присылают отчёты
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-9 gap-2 rounded-xl text-xs font-medium"
            onClick={() => makeTestMutation.mutate()}
            disabled={makeTestMutation.isPending}
          >
            {makeTestMutation.isPending ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <FlaskConical className="size-3.5" />
            )}
            Make test
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-9 gap-2 rounded-xl text-xs font-medium"
            onClick={() => logoutMutation.mutate()}
            disabled={logoutMutation.isPending}
          >
            <LogOut className="size-3.5" />
            Выйти
          </Button>
        </div>
      </header>

      {projects.isError && (
        <p className="text-sm text-destructive">Не удалось загрузить проекты</p>
      )}

      {projects.isLoading && (
        <div className="flex justify-center py-16">
          <Loader2 className="size-8 animate-spin text-muted-foreground" />
        </div>
      )}

      {!projects.isLoading && (projects.data?.length ?? 0) === 0 && (
        <p className="text-sm text-muted-foreground">Проектов пока нет</p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {(projects.data ?? []).map((project) => (
          <ProjectCard
            key={project.slug}
            project={project}
            onDelete={() => setDeleteSlug(project.slug)}
          />
        ))}
      </div>

      <AlertDialog
        open={Boolean(deleteSlug)}
        onOpenChange={(open) => !open && setDeleteSlug(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Удалить тестовый проект?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting
                ? `Проект «${deleting.name}» и все его ошибки будут удалены.`
                : "Тестовый проект и все его ошибки будут удалены."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Отмена</AlertDialogCancel>
            <AlertDialogAction
              disabled={removeProject.isPending || !deleteSlug}
              onClick={(event) => {
                event.preventDefault();
                if (deleteSlug) removeProject.mutate(deleteSlug);
              }}
            >
              Удалить
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function ProjectCard({
  project,
  onDelete,
}: {
  project: Project;
  onDelete: () => void;
}) {
  return (
    <Card className="relative">
      <Link to={`/projects/${project.slug}`} className="absolute inset-0 rounded-xl" />
      <CardHeader>
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-lg">{project.name}</CardTitle>
          {project.is_test && <Badge variant="secondary">тест</Badge>}
        </div>
        <CardDescription>{project.slug}</CardDescription>
      </CardHeader>
      <CardContent className="flex items-end justify-between gap-3">
        <div className="flex gap-6 text-sm">
          <div>
            <p className="text-muted-foreground">Всего</p>
            <p className="text-xl font-semibold">{project.total}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Непрочитанные</p>
            <p className="text-xl font-semibold">{project.unread}</p>
          </div>
        </div>
        {project.is_test && (
          <Button
            variant="destructive"
            size="sm"
            className="relative z-10"
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onDelete();
            }}
          >
            <Trash2 className="size-3.5" />
            Удалить
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
