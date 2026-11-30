/**
 * Records that someone looked at sensitive data: one entry per person and page
 * visit, written once the data is on screen.
 */
import { useEffect } from "react";

import { useSession } from "@/components/access/useAccess";
import { auditService } from "@/services/auditService";
import { USE_MOCKS } from "@/services/source";
import type { AuditModule, AuditRecordRef } from "@/types/access";

export function useSensitiveView(view: { key: string; module: AuditModule; what: string; record?: AuditRecordRef } | null) {
  const { user } = useSession();
  const key = view?.key;
  useEffect(() => {
    if (USE_MOCKS && view) auditService.logView(view);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` identifies the view; the service drops repeats
  }, [key, user.id]);
}
