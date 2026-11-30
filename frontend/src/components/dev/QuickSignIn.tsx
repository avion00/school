/**
 * Development: sign in as any demo account through the real sign-in page, so
 * codes, forced passwords and refusals can all be tried. `?school={slug}` in
 * the address opens that school's list first (testing only).
 */
import { useEffect, useState, useSyncExternalStore } from "react";
import { KeyRound, RotateCcw } from "lucide-react";
import { toast } from "sonner";

import { goTo } from "@/components/dev/goTo";
import { Button } from "@/components/ui/button";
import { accountVersion, subscribeAccounts } from "@/services/auth/accountStore";
import { devAccounts, type DevAccount, type DevGroup } from "@/services/auth/devAccounts";
import { setPrefill } from "@/services/auth/devPrefill";
import { authService } from "@/services/authService";
import { DEMO_PASSWORD } from "@/services/secretVault";

async function signInAs(account: DevAccount) {
  try {
    await authService.signOut();
    account.prepare?.();
    goTo("/login");
    setPrefill({ identifier: account.identifier, password: account.password ?? DEMO_PASSWORD });
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "Couldn't sign in.");
  }
}

export function QuickSignIn() {
  const version = useSyncExternalStore(subscribeAccounts, accountVersion);
  const [groups, setGroups] = useState<DevGroup[]>([]);
  const [wanted] = useState(() => new URLSearchParams(window.location.search).get("school"));
  // After the render: reading a school's accounts may build them.
  useEffect(() => setGroups(devAccounts()), [version]);

  const reset = () => {
    authService.resetToDevDefaults();
    void authService.signOut().then(() => window.location.assign("/login"));
  };

  return (
    <div className="space-y-3 border-t border-border pt-4">
      <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-fg-muted">
        <KeyRound className="h-3.5 w-3.5" aria-hidden />
        Quick sign-in
      </p>
      <p className="text-xs text-fg-muted">
        Demo password: <span className="select-all font-mono font-semibold text-fg">{DEMO_PASSWORD}</span>
      </p>
      {groups.map((group, i) => (
        <details key={group.title} open={wanted ? group.slug === wanted : i < 2}>
          <summary className="cursor-pointer text-xs font-medium text-fg">{group.title}</summary>
          <ul className="mt-1.5 space-y-1">
            {group.accounts.map((a) => (
              <li key={a.key} className="flex items-center gap-2">
                <Button size="xs" variant="outline" className="shrink-0" disabled={!a.password} onClick={() => void signInAs(a)}>
                  {a.label}
                </Button>
                <span className="min-w-0 truncate text-2xs text-fg-muted" title={`${a.name} · ${a.username}`}>
                  <span className="select-all font-mono">{a.identifier}</span>
                  {a.identifier !== a.username && <> · {a.username}</>}
                  {!a.password && " · password changed"}
                </span>
              </li>
            ))}
          </ul>
        </details>
      ))}
      <Button size="xs" variant="ghost" onClick={reset}>
        <RotateCcw aria-hidden /> Reset all passwords to dev defaults
      </Button>
    </div>
  );
}
