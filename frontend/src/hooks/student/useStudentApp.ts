/**
 * The student app's queries and `useStudentContext()`: who the student is,
 * which app they get (junior / full / not allowed yet) and which pages the
 * school has switched on. Timetable and notices are kept for offline use.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useSession } from "@/components/access/useAccess";
import { useSetting } from "@/hooks/settings/useSettings";
import { useBranding } from "@/hooks/useBranding";
import { useFeature } from "@/hooks/useFeature";
import { useOnline } from "@/hooks/useOnline";
import { currentSchoolId } from "@/lib/tenancy/context";
import { readCache, writeCache, type CacheKind } from "@/lib/student/offlineCache";
import { studentAppService, type StudentDay, type StudentMe, type StudentNotice } from "@/services/student/studentApp";
import type { ClassTimetable } from "@/types/timetable";

const STALE = 60_000;

/** The signed-in student's record id (null for anyone else). */
export function useMyStudentId(): string | null {
  return useSession().user.links?.studentId ?? null;
}

const keys = {
  all: ["student-app"] as const,
  me: (id: string | null) => ["student-app", id, "me"] as const,
  day: (id: string | null, date: string) => ["student-app", id, "day", date] as const,
  week: (id: string | null, anchor: string) => ["student-app", id, "week", anchor] as const,
  next: (id: string | null, date: string) => ["student-app", id, "next-day", date] as const,
  attendance: (id: string | null) => ["student-app", id, "attendance"] as const,
  comingUp: (id: string | null) => ["student-app", id, "coming-up"] as const,
  notices: (id: string | null) => ["student-app", id, "notices"] as const,
  chapter: (id: string | null, subjectId: string) => ["student-app", id, "chapter", subjectId] as const,
};

/** A query whose last answer is kept on this device and shown first (and when offline). */
export function useCachedQuery<T>(id: string | null, kind: CacheKind, part: string, queryKey: readonly unknown[], fetch: () => Promise<T>) {
  const scope = `${currentSchoolId()}:${id ?? "none"}`;
  const cached = id ? readCache<T>(scope, kind, part) : null;
  const query = useQuery({
    queryKey,
    enabled: !!id,
    staleTime: STALE,
    queryFn: async () => {
      const data = await fetch();
      if (data !== null && data !== undefined) writeCache(scope, kind, data, part);
      return data;
    },
    initialData: cached?.data,
    initialDataUpdatedAt: cached?.at,
  });
  const online = useOnline();
  return { ...query, fromCache: !online && query.data !== undefined && !!cached };
}

export function useStudentMe() {
  const id = useMyStudentId();
  return useCachedQuery<StudentMe | null>(id, "me", "", keys.me(id), studentAppService.me);
}

export function useStudentDay(date: string) {
  const id = useMyStudentId();
  return useCachedQuery<StudentDay | null>(id, "day", date, keys.day(id, date), () => studentAppService.day(date));
}

export function useStudentWeek(anchor: string) {
  const id = useMyStudentId();
  return useCachedQuery<StudentDay[]>(id, "week", anchor, keys.week(id, anchor), () => studentAppService.week(anchor));
}

/** The class's published week (the same lessons as the admin Class Timetable), kept for offline use. */
export function useClassWeek(enabled = true) {
  const id = useMyStudentId();
  const q = useCachedQuery<ClassTimetable | null>(id, "week", "class", ["student-app", id, "class-week"], studentAppService.classWeek);
  return enabled ? q : { ...q, data: undefined };
}

export function useNextSchoolDay(date: string, enabled: boolean) {
  const id = useMyStudentId();
  return useQuery({ queryKey: keys.next(id, date), queryFn: () => studentAppService.nextSchoolDay(date), enabled: !!id && enabled, staleTime: STALE });
}

export function useOwnAttendance(enabled = true) {
  const id = useMyStudentId();
  return useQuery({ queryKey: keys.attendance(id), queryFn: studentAppService.attendance, enabled: !!id && enabled, staleTime: STALE });
}

export function useComingUp() {
  const id = useMyStudentId();
  return useQuery({ queryKey: keys.comingUp(id), queryFn: studentAppService.comingUp, enabled: !!id, staleTime: STALE });
}

export function useStudentNotices(enabled = true) {
  const id = useMyStudentId();
  const q = useCachedQuery<StudentNotice[]>(id, "notices", "", keys.notices(id), studentAppService.notices);
  return enabled ? q : { ...q, data: undefined };
}

export function useCurrentChapter(subjectId: string | null) {
  const id = useMyStudentId();
  return useQuery({ queryKey: keys.chapter(id, subjectId ?? ""), queryFn: () => studentAppService.currentChapter(subjectId!), enabled: !!id && !!subjectId, staleTime: STALE });
}

export function useMyIdCard() {
  const id = useMyStudentId();
  return useQuery({ queryKey: ["student-app", id, "id-card"], queryFn: studentAppService.idCard, enabled: !!id, staleTime: 5 * STALE });
}

/** Pull-to-refresh: load everything on the student's screens again. */
export function useRefreshStudentApp() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: keys.all });
}

export interface StudentFeatures {
  timetable: boolean;
  homework: boolean;
  results: boolean;
  notices: boolean;
  attendance: boolean;
  messages: boolean;
  requests: boolean;
  fees: boolean;
  aiHelper: boolean;
  quizzes: boolean;
  onlineClasses: boolean;
  /** Leave requests: Class 11–12 only. */
  leave: boolean;
}

export type StudentMode = "junior" | "full";

export interface StudentContext {
  status: "loading" | "ready" | "missing";
  student: StudentMe | null;
  mode: StudentMode;
  /** Below the school's "login from" class: the app shows the Parent-app page instead. */
  blocked: boolean;
  loginFrom: number;
  features: StudentFeatures;
  branding: ReturnType<typeof useBranding>;
  fromCache: boolean;
}

export function useStudentContext(): StudentContext {
  const me = useStudentMe();
  const loginFrom = useSetting("roles.studentLoginFrom");
  const juniorFrom = useSetting("roles.studentJuniorFrom");
  const juniorTo = useSetting("roles.studentJuniorTo");
  const branding = useBranding();
  const flags = {
    timetable: useFeature("student.timetable"),
    homework: useFeature("student.homework"),
    results: useFeature("student.results"),
    notices: useFeature("student.notices"),
    attendance: useFeature("student.attendance"),
    messages: useFeature("student.messages"),
    requests: useFeature("student.requests"),
    fees: useFeature("student.fees"),
    aiHelper: useFeature("student.aiHelper"),
    quizzes: useFeature("student.quizzes"),
    onlineClasses: useFeature("student.onlineClasses"),
    leave: useFeature("student.leave"),
  };
  const student = me.data ?? null;
  const grade = student?.grade ?? 0;
  return {
    status: student ? "ready" : me.isLoading ? "loading" : "missing",
    student,
    mode: student && grade >= juniorFrom && grade <= juniorTo ? "junior" : "full",
    blocked: !!student && grade < loginFrom,
    loginFrom,
    features: { ...flags, leave: flags.leave && grade >= 11 },
    branding,
    fromCache: me.fromCache,
  };
}

export function useMarkNoticeRead() {
  const id = useMyStudentId();
  const qc = useQueryClient();
  return (noticeId: string) =>
    void studentAppService
      .markNoticeRead(noticeId)
      .then(() => qc.invalidateQueries({ queryKey: keys.notices(id) }))
      .catch(() => undefined);
}

export function useAcknowledgeNotice() {
  const id = useMyStudentId();
  const qc = useQueryClient();
  return useMutation({ mutationFn: studentAppService.acknowledgeNotice, onSuccess: () => qc.invalidateQueries({ queryKey: keys.notices(id) }) });
}

export function useAgenda(from: string, to: string) {
  const id = useMyStudentId();
  return useQuery({ queryKey: ["student-app", id, "agenda", from, to], queryFn: () => studentAppService.agenda(from, to), enabled: !!id, staleTime: STALE, placeholderData: (p) => p });
}

export function useStudentEvent(eventId: string | null) {
  const id = useMyStudentId();
  return useQuery({ queryKey: ["student-app", id, "event", eventId], queryFn: () => studentAppService.event(eventId!), enabled: !!id && !!eventId, staleTime: STALE });
}

export function useRsvp(eventId: string) {
  const id = useMyStudentId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (answer: "going" | "not-going") => studentAppService.rsvp(eventId, answer),
    onSuccess: (data) => qc.setQueryData(["student-app", id, "event", eventId], data),
  });
}
