/**
 * What a school screen says about the tenant: the support-access banner, the
 * trial notice, plan-limit warnings, and (in development) the school code chip.
 */
import { useEffect, useState, useSyncExternalStore } from "react";
import { Clock3, LifeBuoy, TriangleAlert } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { StatusChip } from "@/components/ui/StatusChip";
import { useTenant } from "@/hooks/useTenant";
import { limitMessage } from "@/lib/tenancy/modules";
import { minutesLeft } from "@/lib/tenancy/support";
import { daysBetween } from "@/lib/finance/calendar";
import { ACCESS_TODAY } from "@/services/accessSession";
import { getTenantBadge, subscribeTenantBadge } from "@/services/platform/devFlags";
import { endSupport } from "@/services/platform/supportService";
import { planUsage } from "@/services/platform/usage";
import { MOCK_AUTH } from "@/services/source";

const Banner = ({ tone, icon: Icon, children }: { tone: "warning" | "info"; icon: typeof Clock3; children: React.ReactNode }) => (
  <div
    role="status"
    className={`mx-4 mb-3 flex flex-wrap items-center gap-3 rounded-tile border px-4 py-2.5 text-sm text-fg md:mx-6 print:hidden ${
      tone === "warning" ? "border-warning/40 bg-warning-soft" : "border-info/40 bg-info-soft"
    }`}
  >
    <Icon aria-hidden className={`h-4 w-4 shrink-0 ${tone === "warning" ? "text-warning" : "text-info"}`} />
    {children}
  </div>
);

/** Stays on screen for the whole support session. */
export function SupportBanner() {
  const { supportSession } = useTenant();
  const navigate = useNavigate();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  if (!supportSession) return null;
  const mode = supportSession.mode === "read-only" ? "Read-only" : "Full access";
  return (
    <div className="sticky top-0 z-30">
      <Banner tone="warning" icon={LifeBuoy}>
        <p className="min-w-0 flex-1 font-medium">
          Support access by {supportSession.platformUserName} · {mode} · ends in {minutesLeft(supportSession, now)} min
        </p>
        <Button
          size="xs"
          variant="outline"
          onClick={() => {
            endSupport(supportSession.id);
            navigate("/platform/schools", { replace: true });
          }}
        >
          End session
        </Button>
      </Banner>
    </div>
  );
}

/** A school on trial is told how long is left. */
export function TrialNotice() {
  const { school } = useTenant();
  if (school?.status !== "trial" || !school.trialEndsAt) return null;
  const left = daysBetween(ACCESS_TODAY, school.trialEndsAt);
  return (
    <Banner tone="info" icon={Clock3}>
      <p>
        <span className="font-medium">{left >= 0 ? `Trial · ${left} ${left === 1 ? "day" : "days"} left.` : "The trial has ended."}</span>{" "}
        <span className="text-fg-muted">Contact support to move to a plan.</span>
      </p>
    </Banner>
  );
}

/** A non-blocking warning as the school nears a plan limit. */
export function PlanLimitWarning({ kind }: { kind: "students" | "smsPerMonth" }) {
  const { school } = useTenant();
  const { data: used } = useQuery({ queryKey: ["plan-usage", kind], queryFn: () => planUsage(kind), enabled: MOCK_AUTH && !!school, staleTime: 30_000 });
  const message = school && used !== undefined ? limitMessage(kind, used, school.limits[kind]) : null;
  if (!message) return null;
  return (
    <div role="status" className="mb-grid flex items-center gap-3 rounded-tile border border-warning/40 bg-warning-soft px-4 py-2.5 text-sm text-fg">
      <TriangleAlert aria-hidden className="h-4 w-4 shrink-0 text-warning" />
      <p>{message}</p>
    </div>
  );
}

/** Development: which school the screen belongs to. */
export function TenantBadge() {
  const { school } = useTenant();
  const on = useSyncExternalStore(subscribeTenantBadge, getTenantBadge, getTenantBadge);
  if (!import.meta.env.DEV || !on || !school) return null;
  return (
    <StatusChip tone="info" title={school.name}>
      {school.code}
    </StatusChip>
  );
}
