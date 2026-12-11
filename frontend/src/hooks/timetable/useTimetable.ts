import { useCallback, useEffect, useRef, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";

import { useSchoolNow } from "@/hooks/useSchoolNow";
import { isoDay } from "@/lib/dates";
import { generateTimetable } from "@/lib/scheduler/generate";
import type { GenerateMessage, GenerateRequest } from "@/lib/scheduler/scheduler.worker";
import { aiService } from "@/services/aiService";
import { timetableService, type PublishInput } from "@/services/timetableService";
import type {
  AdjustmentInput,
  BellSchedule,
  CellRef,
  ClassTimetable,
  Conflict,
  GenerationConfig,
  GenerationProgress,
  GenerationResult,
  Lesson,
  MasterTimetable,
  Room,
  SchoolDay,
  SpecialDay,
  TeacherAvailability,
  TimetableRules,
  TimetableSuggestionScope,
} from "@/types/timetable";

/**
 * Query keys. Everything is under ["timetable"], so one invalidation refreshes
 * the module. Writes also refresh Teacher, Attendance and Dashboard views,
 * which read the same lessons and substitutions.
 */
export const timetableKeys = {
  all: ["timetable"] as const,
  reference: () => ["timetable", "reference"] as const,
  overview: (date: string) => ["timetable", "overview", date] as const,
  now: (minute: string) => ["timetable", "now", minute] as const,
  klass: (classId: string, sectionId: string, mode: "view" | "edit") => ["timetable", "class", classId, sectionId, mode] as const,
  teacher: (teacherId: string, weekOf: string) => ["timetable", "teacher", teacherId, weekOf] as const,
  freeBusy: (date: string) => ["timetable", "free-busy", date] as const,
  master: (by: MasterTimetable["by"], day: SchoolDay) => ["timetable", "master", by, day] as const,
  masterGrid: (by: MasterTimetable["by"], date: string, source: string) => ["timetable", "master-grid", by, date, source] as const,
  rooms: (date: string) => ["timetable", "room-usage", date] as const,
  conflicts: (versionId?: string) => ["timetable", "conflicts", versionId ?? "published"] as const,
  fixes: (lessonId: string) => ["timetable", "fixes", lessonId] as const,
  versions: () => ["timetable", "versions"] as const,
  compare: (a: string, b: string) => ["timetable", "compare", a, b] as const,
  metrics: (versionId?: string) => ["timetable", "metrics", versionId ?? "published"] as const,
  bells: () => ["timetable", "bells"] as const,
  specialDays: (month: string) => ["timetable", "special-days", month] as const,
  adjustments: (date: string) => ["timetable", "adjustments", date] as const,
  choices: (adjustmentId: string) => ["timetable", "choices", adjustmentId] as const,
  choicesFor: (date: string, slotId: string, sectionId: string) => ["timetable", "choices", date, slotId, sectionId] as const,
  rules: () => ["timetable", "rules"] as const,
  availability: (teacherId: string) => ["timetable", "availability", teacherId] as const,
  roomList: () => ["timetable", "rooms"] as const,
  notifications: () => ["timetable", "notifications"] as const,
  lastConfig: () => ["timetable", "last-config"] as const,
  ai: (scope: TimetableSuggestionScope) => ["timetable", "ai", "suggestions", scope] as const,
  aiBell: (scheduleId: string) => ["timetable", "ai", "bell", scheduleId] as const,
  aiRules: (rules: TimetableRules | null) => ["timetable", "ai", "rules", rules] as const,
  aiConflict: (id: string) => ["timetable", "ai", "conflict", id] as const,
};

const STALE = 30_000;

/** After a write: every view that reads the timetable store. */
export function refreshTimetable(qc: QueryClient) {
  for (const queryKey of [["timetable"], ["teachers"], ["attendance"], ["dashboard"]]) void qc.invalidateQueries({ queryKey });
}

/** Shared mutation shape: run, then refresh everything that reads the store. */
function useTimetableWrite<A, R>(fn: (args: A) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSettled: () => refreshTimetable(qc) });
}

/* ── Reads ────────────────────────────────────────────────────────────── */

export const useTimetableReference = () => useQuery({ queryKey: timetableKeys.reference(), queryFn: timetableService.getReference, staleTime: STALE });

export const useTimetableOverview = (date: string) =>
  useQuery({ queryKey: timetableKeys.overview(date), queryFn: () => timetableService.getOverview(date), staleTime: STALE, placeholderData: keepPreviousData });

/** What runs right now; refetches when the school clock's minute changes (time travel included). */
export function useHappeningNow() {
  const now = useSchoolNow(30_000);
  const minute = `${isoDay(now)} ${now.getHours()}:${now.getMinutes()}`;
  return useQuery({ queryKey: timetableKeys.now(minute), queryFn: timetableService.getHappeningNow, placeholderData: keepPreviousData });
}

export const useClassTimetable = (classId: string, sectionId: string, mode: "view" | "edit") =>
  useQuery({
    queryKey: timetableKeys.klass(classId, sectionId, mode),
    queryFn: () => timetableService.getClassTimetable(classId, sectionId, mode),
    enabled: Boolean(classId && sectionId),
    placeholderData: keepPreviousData,
  });

export const useTeacherWeek = (teacherId: string, weekOf: string) =>
  useQuery({ queryKey: timetableKeys.teacher(teacherId, weekOf), queryFn: () => timetableService.getTeacherTimetable(teacherId, weekOf), enabled: Boolean(teacherId), placeholderData: keepPreviousData });

export const useTeachersFreeBusy = (date: string, enabled = true) =>
  useQuery({ queryKey: timetableKeys.freeBusy(date), queryFn: () => timetableService.getTeachersFreeBusy(date), enabled, placeholderData: keepPreviousData });

export const useMasterTimetable = (by: MasterTimetable["by"], day: SchoolDay) =>
  useQuery({ queryKey: timetableKeys.master(by, day), queryFn: () => timetableService.getMasterTimetable({ by, day }), placeholderData: keepPreviousData });

/** Under the timetable key, so publishing or a curriculum change refreshes it. */
export const usePeriodMismatches = () => useQuery({ queryKey: ["timetable", "mismatches"], queryFn: () => timetableService.getPeriodMismatches() });

export const useMasterGrid = (by: MasterTimetable["by"], date: string, source: "published" | "draft" = "published") =>
  useQuery({ queryKey: timetableKeys.masterGrid(by, date, source), queryFn: () => timetableService.getMasterGrid({ by, date, source }), placeholderData: keepPreviousData });

export const useRoomUsage = (date: string) => useQuery({ queryKey: timetableKeys.rooms(date), queryFn: () => timetableService.getRoomUsage(date), staleTime: STALE });

export const useTimetableConflicts = (versionId?: string) =>
  useQuery({ queryKey: timetableKeys.conflicts(versionId), queryFn: () => timetableService.getConflicts(versionId) });

export const useSuggestedFixes = (lessonId: string | null) =>
  useQuery({ queryKey: timetableKeys.fixes(lessonId ?? ""), queryFn: () => timetableService.suggestFixes(lessonId ?? ""), enabled: Boolean(lessonId) });

export const useTimetableVersions = () => useQuery({ queryKey: timetableKeys.versions(), queryFn: timetableService.getVersions });

export const useVersionCompare = (a: string | null, b: string | null) =>
  useQuery({ queryKey: timetableKeys.compare(a ?? "", b ?? ""), queryFn: () => timetableService.compareVersions(a ?? "", b ?? ""), enabled: Boolean(a && b) });

export const useTimetableMetrics = (versionId?: string) => useQuery({ queryKey: timetableKeys.metrics(versionId), queryFn: () => timetableService.getMetrics(versionId) });

export const useBellSchedules = () => useQuery({ queryKey: timetableKeys.bells(), queryFn: timetableService.getBellSchedules, staleTime: STALE });

export const useSpecialDays = (month: string) => useQuery({ queryKey: timetableKeys.specialDays(month), queryFn: () => timetableService.getSpecialDays(month), placeholderData: keepPreviousData });

export const useAdjustments = (date: string) =>
  useQuery({ queryKey: timetableKeys.adjustments(date), queryFn: () => timetableService.getAdjustments(date), placeholderData: keepPreviousData });

export const useSubstituteChoices = (adjustmentId: string | null) =>
  useQuery({ queryKey: timetableKeys.choices(adjustmentId ?? ""), queryFn: () => timetableService.getSubstituteChoices(adjustmentId ?? ""), enabled: Boolean(adjustmentId) });

export const useSubstituteChoicesFor = (date: string, slotId: string, sectionId: string) =>
  useQuery({ queryKey: timetableKeys.choicesFor(date, slotId, sectionId), queryFn: () => timetableService.getSubstituteChoicesFor(date, slotId, sectionId), enabled: Boolean(date && slotId && sectionId) });

export const useTimetableRules = () => useQuery({ queryKey: timetableKeys.rules(), queryFn: timetableService.getRules });

export const useAvailability = (teacherId: string) =>
  useQuery({ queryKey: timetableKeys.availability(teacherId), queryFn: () => timetableService.getAvailability(teacherId), enabled: Boolean(teacherId) });

export const useRooms = () => useQuery({ queryKey: timetableKeys.roomList(), queryFn: timetableService.getRooms, staleTime: STALE });

export const useTimetableNotifications = () => useQuery({ queryKey: timetableKeys.notifications(), queryFn: timetableService.getNotifications });

export const useLastGenerationConfig = () => useQuery({ queryKey: timetableKeys.lastConfig(), queryFn: timetableService.getLastConfig });

/* ── AI ───────────────────────────────────────────────────────────────── */

export const useTimetableSuggestions = (scope: TimetableSuggestionScope) =>
  useQuery({ queryKey: timetableKeys.ai(scope), queryFn: () => aiService.getTimetableSuggestions(scope), staleTime: STALE });

export const useBellSmartAdjust = (scheduleId: string) =>
  useQuery({ queryKey: timetableKeys.aiBell(scheduleId), queryFn: () => aiService.smartAdjustBellSchedule(scheduleId), enabled: Boolean(scheduleId) });

export const useRulesFeasibility = (rules: TimetableRules | null) =>
  useQuery({ queryKey: timetableKeys.aiRules(rules), queryFn: () => (rules ? aiService.checkRulesFeasibility(rules) : null), enabled: Boolean(rules), placeholderData: keepPreviousData });

export const useConflictExplanation = (conflict: Conflict | null) =>
  useQuery({ queryKey: timetableKeys.aiConflict(conflict?.id ?? ""), queryFn: () => (conflict ? aiService.explainConflict(conflict) : null), enabled: Boolean(conflict) });

/* ── Draft edits ──────────────────────────────────────────────────────── */

/** Optimistic draft edit: every cached class timetable in edit mode gets `patch` at once; restored on error. */
function useOptimisticDraft<A, R>(fn: (args: A) => Promise<R>, patch: (lessons: ClassTimetable["lessons"], args: A) => ClassTimetable["lessons"]) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onMutate: async (args: A) => {
      await qc.cancelQueries({ queryKey: ["timetable", "class"] });
      const before = qc.getQueriesData<ClassTimetable | null>({ queryKey: ["timetable", "class"] });
      for (const [key, data] of before) if (data?.isDraft) qc.setQueryData<ClassTimetable>(key, { ...data, lessons: patch(data.lessons, args) });
      return { before };
    },
    onError: (_e, _a, context) => {
      for (const [key, data] of context?.before ?? []) qc.setQueryData(key, data);
    },
    onSettled: () => refreshTimetable(qc),
  });
}

/** Move a lesson (swapping with the lesson already in that period). */
export const useMoveLesson = () =>
  useOptimisticDraft(
    ({ lessonId, target }: { lessonId: string; target: CellRef }) => timetableService.moveLesson(lessonId, target),
    (lessons, { lessonId, target }) => {
      const l = lessons.find((x) => x.id === lessonId);
      if (!l) return lessons;
      const occupant = lessons.find((x) => x.id !== l.id && x.sectionId === l.sectionId && x.day === target.day && x.slotId === target.slotId);
      return lessons.map((x) => (x.id === l.id ? { ...x, ...target } : occupant && x.id === occupant.id ? { ...x, day: l.day, slotId: l.slotId } : x));
    },
  );

export const useSwapLessons = () =>
  useOptimisticDraft(
    ({ a, b }: { a: string; b: string }) => timetableService.swapLessons(a, b),
    (lessons, { a, b }) => {
      const la = lessons.find((x) => x.id === a);
      const lb = lessons.find((x) => x.id === b);
      if (!la || !lb) return lessons;
      return lessons.map((x) => (x.id === a ? { ...x, day: lb.day, slotId: lb.slotId } : x.id === b ? { ...x, day: la.day, slotId: la.slotId } : x));
    },
  );
export const useAddLesson = () => useTimetableWrite((data: Parameters<typeof timetableService.addLesson>[0]) => timetableService.addLesson(data));
export const useRemoveLesson = () => useTimetableWrite((id: string) => timetableService.removeLesson(id));
export const useEditLesson = () =>
  useTimetableWrite(({ id, patch }: { id: string; patch: Parameters<typeof timetableService.editLesson>[1] }) => timetableService.editLesson(id, patch));
export const useLockLesson = () => useTimetableWrite(({ id, locked }: { id: string; locked: boolean }) => timetableService.lockLesson(id, locked));
export const useUndoChange = () => useTimetableWrite(({ sectionId, changeId }: { sectionId: string; changeId?: string }) => timetableService.undoChange(sectionId, changeId));
export const useRedoChange = () => useTimetableWrite((sectionId: string) => timetableService.redoChange(sectionId));
export const useDiscardDraft = () => useTimetableWrite((sectionId?: string) => timetableService.discardDraft(sectionId));
export const usePublishTimetable = () => useTimetableWrite((input: PublishInput) => timetableService.publish(input));
export const useRestoreVersion = () => useTimetableWrite((id: string) => timetableService.restoreVersion(id));

/* ── Bell schedules, adjustments, rules ───────────────────────────────── */

export const useSaveBellSchedule = () =>
  useTimetableWrite((input: BellSchedule | { schedule: BellSchedule; effectiveFrom?: string; flag?: boolean }) =>
    "schedule" in input ? timetableService.saveBellSchedule(input.schedule, { effectiveFrom: input.effectiveFrom, flag: input.flag }) : timetableService.saveBellSchedule(input),
  );
export const useCreateBellSchedule = () =>
  useTimetableWrite(({ name, type, from }: { name: string; type?: BellSchedule["type"]; from?: { kind: "template" | "duplicate" | "empty"; sourceId?: string } }) => timetableService.createBellSchedule(name, type, from));
export const useDuplicateBellSchedule = () => useTimetableWrite((id: string) => timetableService.duplicateBellSchedule(id));
export const useDeleteBellSchedule = () => useTimetableWrite((id: string) => timetableService.deleteBellSchedule(id));
export const useArchiveBellSchedule = () => useTimetableWrite((id: string) => timetableService.archiveBellSchedule(id));
export const useRestoreBellSchedule = () => useTimetableWrite((id: string) => timetableService.restoreBellSchedule(id));
export const useSetSpecialDay = () =>
  useTimetableWrite(({ date, day }: { date: string; day: Omit<SpecialDay, "date"> | null }) => timetableService.setSpecialDay(date, day));

export const useCreateAdjustment = () => useTimetableWrite((input: AdjustmentInput) => timetableService.createAdjustment(input));
export const useAssignAdjustment = () =>
  useTimetableWrite(({ id, teacherId, notify, reason }: { id: string; teacherId: string; notify?: boolean; reason?: string }) => timetableService.assignAdjustment(id, teacherId, { notify, reason }));
export const useSendTeacherTimetable = () => useTimetableWrite((teacherId: string) => timetableService.sendTeacherTimetable(teacherId));
export const useApproveAdjustment = () => useTimetableWrite((id: string) => timetableService.approveAdjustment(id));
export const useRejectAdjustment = () => useTimetableWrite((id: string) => timetableService.rejectAdjustment(id));
export const useNotifyAdjustments = () => useTimetableWrite((date: string) => timetableService.notifyAdjustments(date));
export const useRemoveAdjustment = () => useTimetableWrite((id: string) => timetableService.removeAdjustment(id));
export const useApproveAllAdjustments = () => useTimetableWrite((date: string) => timetableService.approveAllAdjustments(date));
export const useRemindAdjustment = () => useTimetableWrite((id: string) => timetableService.remindAdjustment(id));

export const useSaveRules = () => useTimetableWrite((rules: TimetableRules) => timetableService.saveRules(rules));
export const useResetRules = () => useTimetableWrite(() => timetableService.resetRules());
export const useSaveAvailability = () =>
  useTimetableWrite(({ teacherId, cells }: { teacherId: string; cells: TeacherAvailability[] }) => timetableService.saveAvailability(teacherId, cells));
export const useSaveRoom = () => useTimetableWrite((room: Room) => timetableService.saveRoom(room));
export const useDeleteRoom = () => useTimetableWrite((id: string) => timetableService.deleteRoom(id));
export const useApplyGenerated = () =>
  useTimetableWrite(({ lessons, config }: { lessons: Lesson[]; config: GenerationConfig }) => timetableService.applyGenerated(lessons, config));

/* ── Generation (Web Worker) ──────────────────────────────────────────── */

export type GeneratorStatus = "idle" | "running" | "done" | "cancelled" | "error";

export interface GeneratorState {
  status: GeneratorStatus;
  progress: GenerationProgress | null;
  /** Progress messages so far ("Placing Class 8A…"). */
  log: string[];
  result: GenerationResult | null;
  error: string | null;
}

const IDLE: GeneratorState = { status: "idle", progress: null, log: [], result: null, error: null };

const createWorker = () => new Worker(new URL("../../lib/scheduler/scheduler.worker.ts", import.meta.url), { type: "module" });

/**
 * Runs the generator in a Web Worker (inline where workers don't exist, e.g.
 * tests). Cancel terminates the worker; leaving the page does too.
 */
export function useGenerator() {
  const [state, setState] = useState<GeneratorState>(IDLE);
  const worker = useRef<Worker | null>(null);
  const run = useRef(0);

  const stop = useCallback(() => {
    worker.current?.terminate();
    worker.current = null;
  }, []);

  useEffect(() => stop, [stop]);

  const onMessage = useCallback((id: number, m: GenerateMessage) => {
    if (id !== run.current) return;
    if (m.type === "progress") setState((s) => ({ ...s, progress: m.progress, log: s.log.at(-1) === m.progress.message ? s.log : [...s.log, m.progress.message] }));
    else if (m.type === "done") setState((s) => ({ ...s, status: "done", progress: { pct: 100, message: "Done" }, result: m.result, log: m.result.log }));
    else setState((s) => ({ ...s, status: "error", error: m.message }));
  }, []);

  const start = useCallback(
    (config: GenerationConfig) => {
      stop();
      const id = ++run.current;
      const request: GenerateRequest = timetableService.getGenerationInput(config);
      setState({ ...IDLE, status: "running", progress: { pct: 0, message: "Starting…" } });
      if (typeof Worker === "undefined") {
        setTimeout(() => {
          try {
            const result = generateTimetable(request.config, request.ctx, request.base, { onProgress: (progress) => onMessage(id, { type: "progress", progress }) });
            onMessage(id, { type: "done", result });
          } catch (err) {
            onMessage(id, { type: "error", message: err instanceof Error ? err.message : "Generation failed." });
          }
        }, 0);
        return;
      }
      const w = createWorker();
      worker.current = w;
      w.onmessage = (e: MessageEvent<GenerateMessage>) => {
        onMessage(id, e.data);
        if (e.data.type !== "progress") stop();
      };
      w.onerror = () => onMessage(id, { type: "error", message: "Generation stopped unexpectedly." });
      w.postMessage(request);
    },
    [onMessage, stop],
  );

  const cancel = useCallback(() => {
    run.current++;
    stop();
    setState((s) => (s.status === "running" ? { ...s, status: "cancelled" } : s));
  }, [stop]);

  const reset = useCallback(() => {
    run.current++;
    stop();
    setState(IDLE);
  }, [stop]);

  return { ...state, start, cancel, reset };
}
