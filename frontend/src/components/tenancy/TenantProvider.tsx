import { Fragment, useEffect, useRef, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";

import { TenantContext, useTenantState } from "@/hooks/useTenant";

/**
 * Gives the app its school. Moving to another school (or in and out of a support
 * session) drops the cached answers and draws the screens afresh, so nothing of
 * the previous school stays on screen or in memory caches.
 */
export function TenantProvider({ children }: { children: ReactNode }) {
  const tenant = useTenantState();
  const queryClient = useQueryClient();
  const scope = `${tenant.schoolId}|${tenant.supportSession?.id ?? ""}`;
  const previous = useRef(scope);
  const navigate = useNavigate();

  // The development panel lives outside the router.
  useEffect(() => {
    const go = (event: Event) => navigate((event as CustomEvent<string>).detail);
    window.addEventListener("app:navigate", go);
    return () => window.removeEventListener("app:navigate", go);
  }, [navigate]);

  useEffect(() => {
    if (previous.current === scope) return;
    previous.current = scope;
    // Answers for the school that was left (the new screens ask again).
    queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== "me" && !q.getObserversCount() });
  }, [scope, queryClient]);

  return (
    <TenantContext.Provider value={tenant}>
      <Fragment key={scope}>{children}</Fragment>
    </TenantContext.Provider>
  );
}
