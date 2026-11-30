/**
 * Queries and writes for Users & Access. Keys sit under ["access"]; every
 * write refreshes the module (and the messages it may have sent).
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { accessService } from "@/services/accessService";
import type { AccountType, ActivityQuery, UserListQuery } from "@/types/access";

export const accessKeys = {
  all: ["access"] as const,
  q: (...parts: unknown[]) => ["access", ...parts] as const,
};

export function refreshAccess(qc: QueryClient) {
  for (const queryKey of [["access"], ["comm"]]) void qc.invalidateQueries({ queryKey });
}

function useRead<T>(key: readonly unknown[], queryFn: () => Promise<T>, enabled = true) {
  return useQuery({ queryKey: key, queryFn, staleTime: 15_000, enabled, placeholderData: keepPreviousData });
}

/** A write that refreshes the module and shows the service's reason if it refuses. */
export function useAccessWrite<A, R>(fn: (args: A) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onError: (error: Error) => toast.error(error.message || "That didn't work. Try again."),
    onSettled: () => refreshAccess(qc),
  });
}

export const useUsers = (q: UserListQuery) => useRead(accessKeys.q("users", q), () => accessService.getUsers(q));
export const useUserStats = () => useRead(accessKeys.q("stats"), accessService.getStats);
export const useUser = (id: string) => useQuery({ queryKey: accessKeys.q("user", id), queryFn: () => accessService.getUser(id), staleTime: 15_000 });
export const useStudentLookup = (term: string) => useRead(accessKeys.q("student-lookup", term), () => accessService.searchStudents(term), term.trim().length >= 2);

export const useRoles = () => useRead(accessKeys.q("roles"), accessService.getRoles);
export const useRoleMembers = (id: string, search: string) => useRead(accessKeys.q("role-members", id, search), () => accessService.getRoleMembers(id, search), !!id);
export const useRoleCandidates = (id: string, search: string) => useRead(accessKeys.q("role-candidates", id, search), () => accessService.getRoleCandidates(id, search), search.trim().length >= 2);
export const useRoleHistory = (id: string) => useRead(accessKeys.q("role-history", id), () => accessService.getRoleHistory(id), !!id);

export const useProvisionOverview = (linkSiblings: boolean) => useRead(accessKeys.q("provision", linkSiblings), () => accessService.getProvisionOverview(linkSiblings));
export const useRecordOptions = (type: AccountType, search: string) => useRead(accessKeys.q("records", type, search), () => accessService.getRecordOptions(type, search), type !== "admin");

export const useSecurityOverview = (days: number) => useRead(accessKeys.q("security", days), () => accessService.getSecurityOverview(days));
export const useSecurityAlerts = () => useRead(accessKeys.q("alerts"), accessService.getAlerts);
export const useActiveSessions = (enabled: boolean) => useRead(accessKeys.q("sessions"), accessService.getSessions, enabled);
export const useSecurityRules = () => useRead(accessKeys.q("rules"), accessService.getRules);
export const useSecurityActivity = (q: ActivityQuery) => useRead(accessKeys.q("activity", q), () => accessService.getActivity(q));
