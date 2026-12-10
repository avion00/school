import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { parentToolsService } from "@/services/parentToolsService";

/** Everything sits under ["parents", "tools", …], so a write refreshes the Parents module (and the Overview counts). */
export const parentToolsKeys = {
  all: ["parents", "tools"] as const,
  visits: (week: string, staff: string, role: string) => ["parents", "tools", "visits", week, staff, role] as const,
  appointment: (id: string) => ["parents", "tools", "appointment", id] as const,
  slots: (staffId: string, date: string) => ["parents", "tools", "slots", staffId, date] as const,
  visitors: (date: string) => ["parents", "tools", "visitors", date] as const,
  volunteers: () => ["parents", "tools", "volunteers"] as const,
  match: (ids: string) => ["parents", "tools", "match", ids] as const,
  bySkill: (skill: string) => ["parents", "tools", "skill", skill] as const,
  aid: () => ["parents", "tools", "aid"] as const,
  aidApp: (id: string) => ["parents", "tools", "aid", id] as const,
  aidPreview: (id: string, percent: number, amount: number) => ["parents", "tools", "aid", id, "preview", percent, amount] as const,
  aidRules: () => ["parents", "tools", "aid-rules"] as const,
  search: (q: string) => ["parents", "tools", "search", q] as const,
};

const STALE = 15_000;

export const useVisits = (week: string, staff = "", role = "") =>
  useQuery({ queryKey: parentToolsKeys.visits(week, staff, role), queryFn: () => parentToolsService.getVisits(week, staff, role), placeholderData: keepPreviousData, staleTime: STALE });
export const useAppointment = (id: string | null) =>
  useQuery({ queryKey: parentToolsKeys.appointment(id ?? ""), queryFn: () => parentToolsService.getAppointment(id ?? ""), enabled: Boolean(id) });
export const useSlots = (staffId: string, date: string) =>
  useQuery({ queryKey: parentToolsKeys.slots(staffId, date), queryFn: () => parentToolsService.getSlots(staffId, date), enabled: Boolean(staffId && date), placeholderData: keepPreviousData });
export const useVisitorLog = (date: string) =>
  useQuery({ queryKey: parentToolsKeys.visitors(date), queryFn: () => parentToolsService.getVisitorLog(date), placeholderData: keepPreviousData, refetchInterval: 30_000 });
export const useVolunteers = () => useQuery({ queryKey: parentToolsKeys.volunteers(), queryFn: parentToolsService.getVolunteers, staleTime: STALE });
export const useMatchPreview = (shiftIds: string[] | null) =>
  useQuery({ queryKey: parentToolsKeys.match((shiftIds ?? []).join(",")), queryFn: () => parentToolsService.matchPreview(shiftIds ?? undefined), enabled: shiftIds !== null });
export const useParentsBySkill = (skill: string | null) =>
  useQuery({ queryKey: parentToolsKeys.bySkill(skill ?? ""), queryFn: () => parentToolsService.bySkill(skill ?? ""), enabled: Boolean(skill) });
export const useAid = () => useQuery({ queryKey: parentToolsKeys.aid(), queryFn: parentToolsService.getAid, staleTime: STALE });
export const useAidApplication = (id: string | undefined) =>
  useQuery({ queryKey: parentToolsKeys.aidApp(id ?? ""), queryFn: () => parentToolsService.getAidApplication(id ?? ""), enabled: Boolean(id) });
export const useAidPreview = (id: string, percent: number, amount: number) =>
  useQuery({ queryKey: parentToolsKeys.aidPreview(id, percent, amount), queryFn: () => parentToolsService.previewDecision(id, { percent, amount }), enabled: Boolean(id) && (percent > 0 || amount > 0), placeholderData: keepPreviousData });
export const useAidRules = () => useQuery({ queryKey: parentToolsKeys.aidRules(), queryFn: parentToolsService.getAidRules });
export const useParentSearch = (q: string) =>
  useQuery({ queryKey: parentToolsKeys.search(q), queryFn: () => parentToolsService.searchParents(q), enabled: q.trim().length >= 2, placeholderData: keepPreviousData });

/** A write that refreshes Parents, Fees (aid concessions) and Communication (messages sent). */
export function useToolWrite<A, R>(fn: (args: A) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      for (const root of [["parents"], ["finance"], ["comm"], ["dashboard"]]) void qc.invalidateQueries({ queryKey: root });
    },
  });
}
