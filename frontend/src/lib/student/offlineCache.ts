/**
 * The student app keeps the last timetable, homework list and notices it
 * loaded, per school and student, so they still open without a connection.
 * Small JSON in localStorage; anything unreadable is simply ignored.
 */
const PREFIX = "schoolos-student-cache";

export type CacheKind = "week" | "day" | "homework" | "notices" | "me" | "results" | "exams" | "attendance" | "events" | "home";

export interface Cached<T> {
  at: number;
  data: T;
}

const keyOf = (scope: string, kind: CacheKind, part = "") => `${PREFIX}:${scope}:${kind}${part ? `:${part}` : ""}`;

export function readCache<T>(scope: string, kind: CacheKind, part?: string): Cached<T> | null {
  try {
    const raw = window.localStorage.getItem(keyOf(scope, kind, part));
    return raw ? (JSON.parse(raw) as Cached<T>) : null;
  } catch {
    return null;
  }
}

export function writeCache<T>(scope: string, kind: CacheKind, data: T, part?: string) {
  try {
    window.localStorage.setItem(keyOf(scope, kind, part), JSON.stringify({ at: Date.now(), data } satisfies Cached<T>));
  } catch {
    // Storage full or blocked: the app still works online.
  }
}
