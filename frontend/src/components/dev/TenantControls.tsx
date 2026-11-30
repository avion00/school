/** Development: move between schools and platform users, show the tenant chip, check isolation. */
import { useState, useSyncExternalStore } from "react";
import { Building2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { goTo } from "@/components/dev/goTo";
import { Button } from "@/components/ui/button";
import { StatusChip } from "@/components/ui/StatusChip";
import { currentSchoolId, subscribeTenant, withTenant } from "@/lib/tenancy/context";
import { profileOf } from "@/mocks/schools";
import { setDevUser } from "@/services/accessSession";
import { actAsPlatformUser, actAsSchoolUser, getMockSession, mockSessionVersion, subscribeMockSession } from "@/services/platform/authSession";
import { getTenantBadge, setTenantBadge, subscribeTenantBadge } from "@/services/platform/devFlags";
import type { IsolationResult } from "@/services/platform/isolationCheck";
import { identityName } from "@/services/platform/platformNames";
import { platformState, platformVersion, subscribePlatform } from "@/services/platform/platformStore";

const Heading = ({ icon: Icon, children }: { icon: typeof Building2; children: string }) => (
  <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-fg-muted">
    <Icon className="h-3.5 w-3.5" aria-hidden />
    {children}
  </p>
);

export function TenantControls() {
  const schoolId = useSyncExternalStore(subscribeTenant, currentSchoolId);
  useSyncExternalStore(subscribeMockSession, mockSessionVersion);
  useSyncExternalStore(subscribePlatform, platformVersion);
  const badge = useSyncExternalStore(subscribeTenantBadge, getTenantBadge);
  const [results, setResults] = useState<IsolationResult[] | null>(null);
  const [busy, setBusy] = useState(false);
  const session = getMockSession();
  const { schools, platformUsers } = platformState();

  const attempt = (work: () => void) => {
    try {
      work();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't switch.");
    }
  };

  const openSchool = (id: string) =>
    attempt(() => {
      actAsSchoolUser(id, withTenant(id, () => profileOf(id).principal.id));
      setDevUser(null);
      goTo("/");
    });

  const check = async () => {
    setBusy(true);
    try {
      const { runIsolationCheck } = await import("@/services/platform/isolationCheck");
      setResults(runIsolationCheck());
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The check couldn't run.");
    } finally {
      setBusy(false);
    }
  };
  const failed = results?.filter((r) => !r.ok) ?? [];

  return (
    <div className="space-y-3 border-t border-border pt-4">
      <Heading icon={Building2}>School</Heading>
      <div role="group" aria-label="School" className="flex flex-wrap gap-1.5">
        {schools.map((s) => {
          const active = session?.scope === "school" && s.id === schoolId;
          return (
            <Button key={s.id} size="xs" variant={active ? "soft" : "outline"} aria-pressed={active} title={`${s.name} · ${s.status}`} onClick={() => openSchool(s.id)}>
              {s.shortName}
            </Button>
          );
        })}
      </div>
      <Heading icon={ShieldCheck}>Platform users</Heading>
      <div role="group" aria-label="Platform users" className="flex flex-wrap gap-1.5">
        {platformUsers.map((u) => {
          const active = session?.scope === "platform" && session.identityId === u.identityId;
          return (
            <Button key={u.identityId} size="xs" variant={active ? "soft" : "outline"} aria-pressed={active} onClick={() => attempt(() => { actAsPlatformUser(u.identityId); goTo("/platform"); })}>
              {identityName(u.identityId)}
            </Button>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Button size="xs" variant={badge ? "soft" : "outline"} aria-pressed={badge} onClick={() => setTenantBadge(!badge)}>
          Show tenant badge
        </Button>
        <Button size="xs" variant="outline" loading={busy} onClick={() => void check()}>
          Run isolation check
        </Button>
      </div>
      {results && (
        <div role="status" className="space-y-1">
          <StatusChip tone={failed.length ? "danger" : "success"}>{failed.length ? `${failed.length} of ${results.length} checks failed` : `All ${results.length} checks passed`}</StatusChip>
          <ul className="max-h-40 overflow-y-auto text-xs text-fg-muted">
            {results.map((r) => (
              <li key={r.name} className={r.ok ? undefined : "text-danger"}>
                {r.ok ? "✓" : "✗"} {r.name}: {r.detail}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
