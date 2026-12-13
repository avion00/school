/**
 * Changes made without a connection: kept on the device, sent in order when it
 * returns. If someone else changed the same thing meanwhile, the person is
 * shown both values and chooses.
 */
import { withTenant, currentSchoolId } from "@/lib/tenancy/context";
import { tenantState } from "@/lib/tenancy/tenantStore";
import { tenantKey } from "@/lib/tenancy/storage";
import { accessNow, currentSubject } from "@/services/accessSession";
import { isOnline, subscribeConnectivity } from "@/services/connectivity";
import type { MarkStatus } from "@/types/attendance";
import type { ComposeInput } from "@/services/messagingService";
import type { SubmitInput } from "@/types/homework";

export interface MarkPatch {
  theory?: number | null;
  practical?: number | null;
  absent?: boolean;
}

export type QueuedPayload =
  | { kind: "attendance"; records: { studentId: string; sectionId: string; date: string; status: MarkStatus | null }[]; base: Record<string, MarkStatus | null> }
  | { kind: "marks"; examId: string; studentId: string; subjectId: string; patch: MarkPatch; base: MarkPatch; who: string }
  | { kind: "notice"; input: ComposeInput }
  /** A student's homework, sent when the connection is back (idempotent by clientId). */
  | { kind: "homework"; homeworkId: string; input: SubmitInput };

export interface Conflict {
  /** "Aarav Sharma" */
  subject: string;
  mine: string;
  theirs: string;
}

export interface QueuedChange {
  id: string;
  userId: string;
  label: string;
  /** How many changes it holds. */
  count: number;
  at: string;
  payload: QueuedPayload;
  conflicts: Conflict[] | null;
  error: string | null;
}

const storageKey = () => tenantKey("offline-queue");
const listeners = new Set<() => void>();
const synced = new Set<(count: number) => void>();
let items: QueuedChange[] = load();
let version = 0;
let syncing: Promise<void> | null = null;

tenantState("offline-queue", {
  init: () => ({ items: load(), version: 0, syncing: null as Promise<void> | null }),
  save: () => ({ items, version, syncing }),
  load: (s) => ({ items, version, syncing } = s),
});

function load(): QueuedChange[] {
  try {
    return JSON.parse(window.localStorage.getItem(storageKey()) ?? "[]") as QueuedChange[];
  } catch {
    return [];
  }
}

function set(next: QueuedChange[]) {
  items = next;
  version++;
  try {
    window.localStorage.setItem(storageKey(), JSON.stringify(next));
  } catch {
    /* Kept for this page only. */
  }
  listeners.forEach((l) => l());
}

const shown = (v: unknown) => (v === null || v === undefined || v === "" ? "not marked" : String(v));

/** What someone else changed since this was queued. */
async function conflictsOf(p: QueuedPayload, school: string): Promise<Conflict[]> {
  if (p.kind === "attendance") {
    const { attendanceSnapshot } = await import("@/services/attendanceService");
    const store = withTenant(school, () => attendanceSnapshot.read());
    return p.records.flatMap((r) => {
      const now = store.days.get(r.date)?.get(r.studentId)?.status ?? null;
      const base = p.base[r.studentId] ?? null;
      return now === base || now === r.status ? [] : [{ subject: store.students.get(r.studentId)?.name ?? r.studentId, mine: shown(r.status), theirs: shown(now) }];
    });
  }
  if (p.kind === "marks") {
    const { examSnapshot } = await import("@/services/examService");
    const entry = withTenant(school, () => examSnapshot.read()).marks.find((m) => m.examId === p.examId && m.studentId === p.studentId && m.subjectId === p.subjectId);
    return (Object.keys(p.patch) as (keyof MarkPatch)[]).flatMap((field) => {
      const now = entry?.[field] ?? null;
      const base = p.base[field] ?? null;
      return now === base || now === p.patch[field] ? [] : [{ subject: `${p.who} · ${field}`, mine: shown(p.patch[field]), theirs: shown(now) }];
    });
  }
  return [];
}

async function apply(p: QueuedPayload, school: string) {
  if (p.kind === "attendance") {
    const { attendanceService } = await import("@/services/attendanceService");
    await withTenant(school, () => attendanceService.updateAttendance(p.records));
  } else if (p.kind === "marks") {
    const { examService } = await import("@/services/examService");
    await withTenant(school, () => examService.updateMark(p.examId, p.studentId, p.subjectId, p.patch));
  } else if (p.kind === "homework") {
    const { homeworkService } = await import("@/services/homeworkService");
    await withTenant(school, () => homeworkService.submit(p.homeworkId, p.input));
  } else {
    const { messagingService } = await import("@/services/messagingService");
    await withTenant(school, () => messagingService.compose(p.input));
  }
}

async function run() {
  // One school's queue, even if the app moves to another while it sends.
  const school = currentSchoolId();
  const update = (next: (list: QueuedChange[]) => QueuedChange[]) => withTenant(school, () => set(next(items)));
  let sent = 0;
  for (const item of [...items]) {
    if (!isOnline()) break;
    // Only the person who made a change sends it, with their own access.
    if (withTenant(school, () => item.userId !== currentSubject().id) || item.conflicts) continue;
    try {
      const conflicts = await conflictsOf(item.payload, school);
      if (conflicts.length) {
        update((list) => list.map((i) => (i.id === item.id ? { ...i, conflicts } : i)));
        continue;
      }
      await apply(item.payload, school);
      sent += item.count;
      update((list) => list.filter((i) => i.id !== item.id));
    } catch (error) {
      update((list) => list.map((i) => (i.id === item.id ? { ...i, error: error instanceof Error ? error.message : "Couldn't send this change." } : i)));
    }
  }
  if (sent) synced.forEach((l) => l(sent));
}

export const offlineQueue = {
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
  version: () => version,
  /** Told how many changes were sent. */
  onSynced(listener: (count: number) => void): () => void {
    synced.add(listener);
    return () => void synced.delete(listener);
  },
  mine: () => items.filter((i) => i.userId === currentSubject().id),
  /** Changes still to send (not counting those waiting for a choice). */
  pending: () => offlineQueue.mine().reduce((n, i) => n + (i.conflicts ? 0 : i.count), 0),

  add(label: string, count: number, payload: QueuedPayload) {
    set([...items, { id: `q-${Date.now()}-${items.length}`, userId: currentSubject().id, label, count, at: accessNow(), payload, conflicts: null, error: null }]);
  },

  sync(): Promise<void> {
    const school = currentSchoolId();
    syncing ??= run().finally(() => withTenant(school, () => (syncing = null)));
    return syncing;
  },

  /** A conflict was decided: send mine, or keep what is there now. */
  async resolve(id: string, keep: "mine" | "theirs") {
    const item = items.find((i) => i.id === id);
    if (!item) return;
    const school = currentSchoolId();
    if (keep === "mine") await apply(item.payload, school);
    withTenant(school, () => set(items.filter((i) => i.id !== id)));
    if (keep === "mine") synced.forEach((l) => l(item.count));
  },

  discard: (id: string) => set(items.filter((i) => i.id !== id)),
  /** Tests. */
  reset: () => set([]),
};

subscribeConnectivity(() => {
  if (isOnline()) void offlineQueue.sync();
});
