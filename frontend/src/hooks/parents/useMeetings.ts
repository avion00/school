import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { meetingsService } from "@/services/meetingsService";
import type { MeetingPurpose } from "@/types/meetings";

/** Everything sits under ["parents", "meetings", …], so a write refreshes the page, both panels and the Parents overview. */
export const meetingsKeys = {
  all: ["parents", "meetings"] as const,
  overview: () => ["parents", "meetings", "overview"] as const,
  list: (range: string, date: string) => ["parents", "meetings", "list", range, date] as const,
  detail: (id: string) => ["parents", "meetings", "detail", id] as const,
  staff: (ids: string) => ["parents", "meetings", "staff", ids] as const,
  times: (key: string) => ["parents", "meetings", "times", key] as const,
  facts: (studentId: string, purpose: string) => ["parents", "meetings", "facts", studentId, purpose] as const,
};

export const useMeetingsOverview = () => useQuery({ queryKey: meetingsKeys.overview(), queryFn: meetingsService.overview, staleTime: 15_000 });

export const useMeetingList = (range: "day" | "week", date: string) =>
  useQuery({ queryKey: meetingsKeys.list(range, date), queryFn: () => meetingsService.list(range, date), placeholderData: keepPreviousData });

export const useMeetingDetail = (id: string | null) =>
  useQuery({ queryKey: meetingsKeys.detail(id ?? ""), queryFn: () => meetingsService.detail(id ?? ""), enabled: Boolean(id) });

export const useMeetingParent = (id: string | null) =>
  useQuery({ queryKey: ["parents", "meetings", "parent", id ?? ""], queryFn: () => meetingsService.parent(id ?? ""), enabled: Boolean(id) });

export const useMeetingSettings = () => useQuery({ queryKey: ["parents", "meetings", "settings"], queryFn: meetingsService.settings });

export const useMeetingStaff = (studentIds: string[]) =>
  useQuery({ queryKey: meetingsKeys.staff(studentIds.join(",")), queryFn: () => meetingsService.staffFor(studentIds), enabled: studentIds.length > 0, placeholderData: keepPreviousData });

export const useSuggestedTimes = (input: { staffIds: string[]; parentIds: string[]; durationMin: number; prefer?: string }) =>
  useQuery({
    queryKey: meetingsKeys.times(`${input.staffIds.join(",")}|${input.parentIds.join(",")}|${input.durationMin}|${input.prefer ?? ""}`),
    queryFn: () => meetingsService.suggestTimes(input),
    enabled: input.staffIds.length > 0 && input.parentIds.length > 0,
    placeholderData: keepPreviousData,
  });

export const useChildFacts = (studentId: string | undefined, parentId: string | undefined, purpose: MeetingPurpose) =>
  useQuery({ queryKey: meetingsKeys.facts(studentId ?? "", purpose), queryFn: () => meetingsService.childFacts(studentId ?? "", parentId, purpose), enabled: Boolean(studentId) });

/** A meeting write: refreshes Meetings (and the Parents overview) and Communication's logs. */
export function useMeetingWrite<A, R>(fn: (args: A) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      for (const root of [meetingsKeys.all, ["comm"]]) void qc.invalidateQueries({ queryKey: root });
    },
  });
}
