import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bug, Loader2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { getMe, login } from "../api/bugs";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";

export function LoginPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [loginName, setLoginName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const me = useQuery({
    queryKey: ["me"],
    queryFn: getMe,
    retry: false,
  });

  const submit = useMutation({
    mutationFn: () => login(loginName.trim(), password),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      navigate("/", { replace: true });
    },
    onError: () => {
      setError("Неверный логин или пароль");
    },
  });

  if (me.data) return <Navigate to="/" replace />;

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    setError("");
    submit.mutate();
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <form
        onSubmit={onSubmit}
        className="flex w-full max-w-sm flex-col gap-4 rounded-xl border bg-card p-6 shadow-sm"
      >
        <div className="flex items-center gap-2.5">
          <div className="rounded-xl bg-primary/10 p-2 text-primary">
            <Bug className="size-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">Ошибки проектов</h1>
            <p className="text-sm text-muted-foreground">Вход для администратора</p>
          </div>
        </div>
        <label className="flex flex-col gap-1.5 text-sm">
          Логин
          <Input
            value={loginName}
            onChange={(event) => setLoginName(event.target.value)}
            autoComplete="username"
            autoFocus
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm">
          Пароль
          <Input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
          />
        </label>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <Button type="submit" disabled={submit.isPending || !loginName || !password}>
          {submit.isPending && <Loader2 className="size-4 animate-spin" />}
          Войти
        </Button>
      </form>
    </div>
  );
}
