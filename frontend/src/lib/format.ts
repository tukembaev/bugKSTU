import { format } from "date-fns";
import { ru } from "date-fns/locale";

export function formatWhen(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return format(date, "dd.MM.yyyy HH:mm", { locale: ru });
}

export function pretty(value: unknown) {
  if (value == null || value === "") return "—";
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

export function isTruncated(value: unknown): boolean {
  return Boolean(
    value &&
      typeof value === "object" &&
      "_truncated" in value &&
      (value as { _truncated?: boolean })._truncated
  );
}

export function todayStamp() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
