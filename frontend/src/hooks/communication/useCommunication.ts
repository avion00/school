import { useEffect, useMemo, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { aiService } from "@/services/aiService";
import { commNow } from "@/services/commStore";
import { automationRules, type AutomationQuery } from "@/services/automationService";
import { calendarService, type CalendarQuery, type EventInput } from "@/services/calendarService";
import { holidayService, type AcademicYear, type HolidayInput, type ImportRow } from "@/services/holidayService";
import { inboxService, type InboxTab } from "@/services/inboxService";
import { estimateSend, messagingService, type CampaignQuery, type ComposeInput, type LogQuery } from "@/services/messagingService";
import { noticeService, type NoticeEdit, type NoticeQuery } from "@/services/noticeService";
import { surveyService, type SurveyInput } from "@/services/surveyService";
import { templateService, type TemplateQuery } from "@/services/templateService";
import type { Automation, AudienceRule, Channel, Closure, ConversationTag, Template } from "@/types/communication";
import { isOnline } from "@/services/connectivity";
import { queueNotice } from "@/hooks/offlineWrites";

/**
 * Query keys: everything under ["comm"]. Writes refresh communication and the
 * views that show its data (dashboard widgets, attendance alerts, timetable,
 * finance due dates).
 */
export const commKeys = {
  all: ["comm"] as const,
  q: (...parts: unknown[]) => ["comm", ...parts] as const,
};

export function refreshComm(qc: QueryClient, also: string[] = []) {
  for (const k of ["comm", "dashboard", ...also]) void qc.invalidateQueries({ queryKey: [k] });
}

const STALE = 10_000;

function useRead<T>(key: readonly unknown[], fn: () => Promise<T>, opts: { enabled?: boolean; refetchInterval?: number | false } = {}) {
  return useQuery({ queryKey: key, queryFn: fn, staleTime: STALE, placeholderData: keepPreviousData, enabled: opts.enabled ?? true, refetchInterval: opts.refetchInterval });
}

function useWrite<A, R>(fn: (a: A) => Promise<R>, { also = [], quiet = false }: { also?: string[]; quiet?: boolean } = {}) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onError: (e: Error) => {
      if (!quiet) toast.error(e.message || "That didn't work. Try again.");
    },
    onSettled: () => refreshComm(qc, also),
  });
}

/** The communication clock ("now" for every relative time on these pages), ticking. */
export function useCommNow(intervalMs = 30_000) {
  const [now, setNow] = useState(commNow);
  useEffect(() => {
    const t = window.setInterval(() => setNow(commNow()), intervalMs);
    return () => window.clearInterval(t);
  }, [intervalMs]);
  return now;
}

/* ── Messaging / hub / campaigns ──────────────────────────────────────── */

export const useCommOverview = () => useRead(commKeys.q("overview"), messagingService.getOverview, { refetchInterval: 20_000 });
export const useDeliveryFunnel = (days: 7 | 30) => useRead(commKeys.q("funnel", days), () => messagingService.getFunnel(days));
export const useAutomationToday = () => useRead(commKeys.q("automation-today"), messagingService.getAutomationToday, { refetchInterval: 30_000 });
export const useCredits = () => useRead(commKeys.q("credits"), messagingService.getCredits);
export const useBestTime = () => useRead(commKeys.q("best-time"), messagingService.getBestTime);
export const useCampaignReport = (id: string | null) => useRead(commKeys.q("report", id), () => messagingService.getReport(id!), { enabled: !!id });
export const useOutboxMessage = (id: string | null) => useRead(commKeys.q("message", id), () => messagingService.getMessage(id!), { enabled: !!id });
export const useLogs = (q: LogQuery) => useRead(commKeys.q("logs", q), () => messagingService.getLogs(q));

/** Campaigns refresh quickly while something is sending (the progress bar moves). */
export function useCampaigns(q: CampaignQuery) {
  const [fast, setFast] = useState(false);
  const query = useRead(commKeys.q("campaigns", q), () => messagingService.getCampaigns(q), { refetchInterval: fast ? 2_000 : 30_000 });
  const sending = !!query.data?.some((r) => r.status === "sending");
  useEffect(() => setFast(sending), [sending]);
  return query;
}

/** Live recipient and SMS credit estimate while composing (sync; recomputed when inputs change). */
export function useSendEstimate(rules: AudienceRule[], channels: Channel[], smsText: string) {
  const key = JSON.stringify(rules);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => estimateSend(rules, channels, smsText), [key, channels.join(","), smsText]);
}

/** A draft can be saved offline; sending needs the connection. */
export const useCompose = () => useWrite((i: ComposeInput): ReturnType<typeof messagingService.compose> => (!isOnline() && i.draft ? queueNotice(i) : messagingService.compose(i)));
export const useEmergencyAlert = () => useWrite((i: { rules: AudienceRule[]; title: string; message: string; channels: Channel[] }) => messagingService.emergency(i));
export const useCancelMessage = () => useWrite((id: string) => messagingService.cancel(id));
export const useDuplicateMessage = () => useWrite((id: string) => messagingService.duplicate(id));
export const useRetryFailed = () => useWrite((ids?: string[]) => messagingService.retryFailed(ids));
export const useBuyCredits = () => useWrite((n: number) => messagingService.buyCredits(n));

/* ── Notices ──────────────────────────────────────────────────────────── */

export const useNotices = (q: NoticeQuery) => useRead(commKeys.q("notices", q), () => noticeService.list(q));
export const useNoticeCounts = () => useRead(commKeys.q("notice-counts"), noticeService.counts);
export const useNotice = (id: string | null) => useRead(commKeys.q("notice", id), () => noticeService.get(id!), { enabled: !!id });
export const useRecentNotices = (n = 3) => useRead(commKeys.q("recent-notices", n), () => noticeService.recent(n));
export const useDisplayNotices = () => useRead(commKeys.q("display-notices"), noticeService.display, { refetchInterval: 60_000 });
export const useUpdateNotice = () => useWrite(({ id, edit }: { id: string; edit: NoticeEdit }) => noticeService.update(id, edit));
export const usePinNotice = () => useWrite(({ id, pinned }: { id: string; pinned: boolean }) => noticeService.pin(id, pinned));
export const useArchiveNotice = () => useWrite((id: string) => noticeService.archive(id));
export const useRestoreNotice = () => useWrite((id: string) => noticeService.restore(id));
export const useDeleteNotice = () => useWrite((id: string) => noticeService.remove(id));
export const useDuplicateNotice = () => useWrite((id: string) => noticeService.duplicate(id));
export const usePublishNotice = () => useWrite((id: string) => noticeService.publish(id));
export const useRemindNonReaders = () => useWrite(({ id, channel }: { id: string; channel?: "sms" | "app" }) => noticeService.remindNonReaders(id, channel));

/* ── Calendar ─────────────────────────────────────────────────────────── */

export const useCalendar = (q: CalendarQuery) => useRead(commKeys.q("calendar", q), () => calendarService.list(q));
export const useUpcoming = (n = 5) => useRead(commKeys.q("upcoming", n), () => calendarService.upcoming(n));
export const useEvent = (id: string | null) => useRead(commKeys.q("event", id), () => calendarService.get(id!), { enabled: !!id });
export const useEventEffects = (id: string | null) => useRead(commKeys.q("event-effects", id), () => calendarService.effects(id!), { enabled: !!id });
export const useUnsignedConsent = (id: string | null) => useRead(commKeys.q("event-unsigned", id), () => calendarService.unsignedConsent(id!), { enabled: !!id });
export const useCreateEvent = () => useWrite((i: EventInput) => calendarService.create(i), { also: ["timetable"] });
export const useUpdateEvent = () => useWrite(({ id, input }: { id: string; input: EventInput }) => calendarService.update(id, input), { also: ["timetable"] });
export const useDeleteEvent = () => useWrite((id: string) => calendarService.remove(id), { also: ["timetable"] });
export const useRemindEvent = () => useWrite(({ id, nonResponders }: { id: string; nonResponders?: boolean }) => calendarService.remind(id, nonResponders));
export const useToggleChecklist = () => useWrite(({ eventId, itemId, done }: { eventId: string; itemId: string; done: boolean }) => calendarService.toggleChecklist(eventId, itemId, done));
export const useAddChecklistItem = () => useWrite(({ eventId, label }: { eventId: string; label: string }) => calendarService.addChecklistItem(eventId, label));

/** ✨ Event conflicts (AI suggestion; nothing moves without a click). */
export function useEventConflicts(items: { id: string; title: string; category: string; start: string; end: string }[] | undefined) {
  const key = items?.map((i) => `${i.id}:${i.start}:${i.end}`).join("|") ?? "";
  return useQuery({ queryKey: commKeys.q("conflicts", key), queryFn: () => aiService.detectEventConflicts(items ?? []), enabled: !!items, staleTime: 60_000 });
}

/* ── Holidays ─────────────────────────────────────────────────────────── */

export const useHolidayList = (year: AcademicYear) => useRead(commKeys.q("holidays", year), () => holidayService.list(year));
export const useHolidayKpis = (year: AcademicYear) => useRead(commKeys.q("holiday-kpis", year), () => holidayService.kpis(year));
export const useHolidayYear = (year: AcademicYear) => useRead(commKeys.q("holiday-year", year), () => holidayService.yearView(year));
export const useHolidayEffects = (year: AcademicYear) => useRead(commKeys.q("holiday-effects", year), () => holidayService.autoEffects(year));
const HOLIDAY_ALSO = ["attendance", "timetable", "finance", "exams"];
export const useAddHoliday = () => useWrite(({ input, notify }: { input: HolidayInput; notify: boolean }) => holidayService.add(input, notify), { also: HOLIDAY_ALSO });
export const useUpdateHoliday = () => useWrite(({ id, input, notify }: { id: string; input: HolidayInput; notify: boolean }) => holidayService.update(id, input, notify), { also: HOLIDAY_ALSO });
export const useDeleteHoliday = () => useWrite((id: string) => holidayService.remove(id), { also: HOLIDAY_ALSO });
export const useNotifyHoliday = () => useWrite((id: string) => holidayService.notify(id));
export const useCloseSchool = () => useWrite((c: Closure) => holidayService.closeSchool(c), { also: HOLIDAY_ALSO });
export const useImportHolidays = () => useWrite((rows: ImportRow[]) => holidayService.commitImport(rows), { also: HOLIDAY_ALSO });

/* ── Inbox ────────────────────────────────────────────────────────────── */

export const useConversations = (tab: InboxTab, search: string) => useRead(commKeys.q("inbox", tab, search), () => inboxService.list(tab, search), { refetchInterval: 15_000 });
export const useInboxCounts = () => useRead(commKeys.q("inbox-counts"), inboxService.counts, { refetchInterval: 15_000 });
export const useThread = (id: string | null) => useRead(commKeys.q("thread", id), () => inboxService.thread(id!), { enabled: !!id, refetchInterval: 15_000 });
export const useConversation = (id: string | null) => useRead(commKeys.q("conversation", id), () => inboxService.get(id!), { enabled: !!id });
export const useConversationContext = (id: string | null) => useRead(commKeys.q("conversation-context", id), () => inboxService.context(id!), { enabled: !!id });
export const useInboxTeachers = () => useRead(commKeys.q("inbox-teachers"), inboxService.teachers);
export const useStudentSearch = (q: string) => useRead(commKeys.q("student-search", q), () => inboxService.searchStudents(q), { enabled: q.trim().length >= 2 });
export const useMarkRead = () => useWrite((id: string) => inboxService.markRead(id), { quiet: true });
export const useReply = () => useWrite(({ id, body, channel }: { id: string; body: string; channel?: Channel }) => inboxService.reply(id, body, channel));
export const useAssign = () => useWrite(({ id, teacherId }: { id: string; teacherId: string | null }) => inboxService.assign(id, teacherId));
export const useResolve = () => useWrite(({ id, resolved }: { id: string; resolved: boolean }) => inboxService.resolve(id, resolved));
export const useSetTags = () => useWrite(({ id, tags }: { id: string; tags: ConversationTag[] }) => inboxService.setTags(id, tags));
export const useNewConversation = () => useWrite((i: { studentId: string; text: string; tags: ConversationTag[] }) => inboxService.create(i));

/* ── Templates & automations ──────────────────────────────────────────── */

export const useTemplates = (q: TemplateQuery = {}) => useRead(commKeys.q("templates", q), () => templateService.list(q));
export const useSaveTemplate = () => useWrite((t: Omit<Template, "id" | "variables" | "updatedAt"> & { id?: string }) => templateService.save(t), { also: ["attendance"] });
export const useDeleteTemplate = () => useWrite((id: string) => templateService.remove(id), { also: ["attendance"] });
export const useAutomations = (q: AutomationQuery = {}) => useRead(commKeys.q("automations", q), () => automationRules.list(q));
export const useSaveAutomation = () => useWrite((a: Automation) => automationRules.save(a), { also: ["attendance"] });
export const useToggleAutomation = () => useWrite(({ id, enabled }: { id: string; enabled: boolean }) => automationRules.toggle(id, enabled), { also: ["attendance"] });
export const useDeleteAutomation = () => useWrite((id: string) => automationRules.remove(id), { also: ["attendance"] });
export const useSendTest = () => useWrite((id: string) => automationRules.sendTest(id));

/* ── Surveys ──────────────────────────────────────────────────────────── */

export const useSurveys = () => useRead(commKeys.q("surveys"), surveyService.list);
export const useSurveyKpis = () => useRead(commKeys.q("survey-kpis"), surveyService.kpis);
export const useSurveyResults = (id: string | null) => useRead(commKeys.q("survey-results", id), () => surveyService.results(id!), { enabled: !!id });
export const useSaveSurvey = () => useWrite(({ input, id, publish }: { input: SurveyInput; id: string | null; publish: boolean }) => surveyService.save(input, id, publish));
export const usePublishSurvey = () => useWrite((id: string) => surveyService.publish(id));
export const useCloseSurvey = () => useWrite((id: string) => surveyService.close(id));
export const useRemindSurvey = () => useWrite((id: string) => surveyService.remind(id));
