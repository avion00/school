/** React's view of the audit log: queries that refresh as entries are written. */
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";

import { usePermissions, useSession } from "@/components/access/useAccess";
import { auditService } from "@/services/auditService";
import { auditLogService, type AuditQuery } from "@/services/auditLogService";
import { USE_MOCKS } from "@/services/source";
import type { AuditModule } from "@/types/access";

export const useAuditVersion = () => useSyncExternalStore(auditService.subscribe, auditService.version);

/** Who is asking is part of the key: another person sees another log. */
export function useAuditPage(query: AuditQuery) {
  const version = useAuditVersion();
  const { user } = useSession();
  return useQuery({ queryKey: ["audit", "page", user.id, query, version], queryFn: () => auditLogService.getPage(query), placeholderData: keepPreviousData });
}

export function useAuditDetail(id: string) {
  const version = useAuditVersion();
  const { user } = useSession();
  return useQuery({ queryKey: ["audit", "detail", user.id, id, version], queryFn: () => auditLogService.getDetail(id), enabled: !!id, placeholderData: keepPreviousData });
}

export function useRecordHistory(ids: string[], enabled = true) {
  const version = useAuditVersion();
  const { user } = useSession();
  return useQuery({ queryKey: ["audit", "record", user.id, ids, version], queryFn: () => auditLogService.getRecordHistory(ids), enabled: enabled && ids.length > 0, placeholderData: keepPreviousData });
}

export function useMyActivity(since: string) {
  const version = useAuditVersion();
  const { user } = useSession();
  return useQuery({ queryKey: ["audit", "mine", user.id, since, version], queryFn: () => auditLogService.getMine(since), placeholderData: keepPreviousData });
}

export const useLastIntegrityCheck = () => useSyncExternalStore(auditLogService.subscribe, auditLogService.lastCheck);

/** May the acting person read a module's history? (Hide the History tab when not.) */
export function useMayReadHistory(module: AuditModule): boolean {
  // Subscribes to the session, so switching person redraws.
  usePermissions();
  return USE_MOCKS && auditLogService.mayReadModule(module);
}
