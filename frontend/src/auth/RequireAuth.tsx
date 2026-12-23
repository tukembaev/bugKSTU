import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Navigate, Outlet } from "react-router-dom";
import { getMe } from "../api/bugs";
import { isUnauthorized } from "../api/client";

export function RequireAuth() {
  const me = useQuery({
    queryKey: ["me"],
    queryFn: getMe,
    retry: false,
  });

  if (me.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="size-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (me.isError || !me.data) {
    if (me.isError && !isUnauthorized(me.error)) {
      return (
        <div className="flex min-h-screen items-center justify-center p-6">
          <p className="text-sm text-destructive">
            Не удалось проверить сессию. Запущен ли backend?
          </p>
        </div>
      );
    }
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
}
