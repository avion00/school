/** The student Home's data (one query, kept for offline use) and ticking off self-marked tasks. */
import { useCallback, useMemo, useSyncExternalStore } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { useCachedQuery, useMyStudentId, useStudentContext } from "@/hooks/student/useStudentApp";
import { currentSchoolId } from "@/lib/tenancy/context";
import type { HomeData, HomeTask, SelfTask } from "@/lib/student/home";
import { homeworkService } from "@/services/homeworkService";
import { studentHomeService } from "@/services/student/studentHome";

export function useStudentHome(date: string) {
  const id = useMyStudentId();
  const ctx = useStudentContext();
  const parts = { homework: ctx.features.homework, attendance: ctx.features.attendance, results: ctx.features.results && ctx.mode !== "junior", notices: ctx.features.notices };
  const flags = `${Number(parts.homework)}${Number(parts.attendance)}${Number(parts.results)}${Number(parts.notices)}`;
  return useCachedQuery<HomeData | null>(id, "home", date, ["student-app", id, "home", date, flags], () => studentHomeService.home(date, parts));
}

/* ── Revision tasks ticked off on this device (per school and student) ── */

const KEY = "schoolos-student-done";
const EVENT = "schoolos:student-done";
const keyOf = (scope: string) => `${KEY}:${scope}`;

function readDone(scope: string): string {
  try {
    return window.localStorage.getItem(keyOf(scope)) ?? "[]";
  } catch {
    return "[]";
  }
}

function subscribe(listener: () => void) {
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}

/** Task ids the student has ticked off, and a way to tick one. */
export function useDoneTasks(): [ReadonlySet<string>, (taskId: string) => void] {
  const id = useMyStudentId();
  const scope = `${currentSchoolId()}:${id ?? "none"}`;
  const raw = useSyncExternalStore(subscribe, () => readDone(scope), () => "[]");
  const done = useMemo(() => {
    try {
      return new Set<string>(JSON.parse(raw) as string[]);
    } catch {
      return new Set<string>();
    }
  }, [raw]);
  const mark = useCallback(
    (taskId: string) => {
      try {
        const next = [...new Set([...(JSON.parse(readDone(scope)) as string[]), taskId])].slice(-200);
        window.localStorage.setItem(keyOf(scope), JSON.stringify(next));
      } catch {
        // Storage blocked: the tick lasts until the page reloads.
      }
      window.dispatchEvent(new Event(EVENT));
    },
    [scope],
  );
  return [done, mark];
}

/**
 * Ticks a task: revision is remembered on this device; homework with nothing
 * to hand in is marked as done with the school (the same as "Mark as done").
 */
export function useCompleteTask() {
  const id = useMyStudentId();
  const qc = useQueryClient();
  const [, mark] = useDoneTasks();
  return useMutation({
    mutationFn: async (task: HomeTask) => {
      if (task.kind === "homework" && task.homeworkId) await homeworkService.submit(task.homeworkId, { clientId: `home-${task.homeworkId}-${Date.now()}` });
      else mark(task.id);
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["student-app", id] }),
  });
}

/* ── Tasks the student added (Practice Plan), on this device ─────────── */

const SELF_KEY = "schoolos-student-self-tasks";
const SELF_EVENT = "schoolos:student-self-tasks";

function readSelf(scope: string): string {
  try {
    return window.localStorage.getItem(`${SELF_KEY}:${scope}`) ?? "[]";
  } catch {
    return "[]";
  }
}

function subscribeSelf(listener: () => void) {
  window.addEventListener(SELF_EVENT, listener);
  return () => window.removeEventListener(SELF_EVENT, listener);
}

/**
 * Practice steps added from Results ("Add to My Tasks"). There is no tasks
 * store yet, so they live on this device per school and student; Home's My
 * Tasks lists them and ticking one uses the same "done" list as revision.
 */
export function useSelfTasks(): [SelfTask[], (tasks: Omit<SelfTask, "addedAt">[]) => number] {
  const id = useMyStudentId();
  const scope = `${currentSchoolId()}:${id ?? "none"}`;
  const raw = useSyncExternalStore(subscribeSelf, () => readSelf(scope), () => "[]");
  const tasks = useMemo(() => {
    try {
      return JSON.parse(raw) as SelfTask[];
    } catch {
      return [];
    }
  }, [raw]);
  const add = useCallback(
    (list: Omit<SelfTask, "addedAt">[]) => {
      let added = 0;
      try {
        const now = JSON.parse(readSelf(scope)) as SelfTask[];
        const have = new Set(now.map((t) => t.id));
        const fresh = list.filter((t) => !have.has(t.id)).map((t) => ({ ...t, addedAt: Date.now() }));
        added = fresh.length;
        window.localStorage.setItem(`${SELF_KEY}:${scope}`, JSON.stringify([...now, ...fresh].slice(-50)));
      } catch {
        // Storage blocked: nothing is kept.
      }
      window.dispatchEvent(new Event(SELF_EVENT));
      return added;
    },
    [scope],
  );
  return [tasks, add];
}
