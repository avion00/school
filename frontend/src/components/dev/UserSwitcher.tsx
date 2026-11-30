import { useState, useSyncExternalStore } from "react";
import { UserCog } from "lucide-react";

import { useSession } from "@/components/access/useAccess";
import { Button } from "@/components/ui/button";
import { setDevUser } from "@/services/accessSession";
import { goTo } from "@/components/dev/goTo";
import { currentSchoolId, subscribeTenant } from "@/lib/tenancy/context";
import { tenantKey } from "@/lib/tenancy/storage";
import { actAsSchoolUser, getMockSession } from "@/services/platform/authSession";
import { MOCK_AUTH } from "@/services/source";

/** The demo users (their accounts are loaded when one is chosen). */
const DEMO = [
  { key: "school-admin", label: "School Admin" },
  { key: "principal", label: "Principal" },
  { key: "accountant", label: "Accountant" },
  { key: "class-teacher", label: "Class Teacher" },
  { key: "teacher", label: "Teacher" },
  { key: "parent", label: "Parent" },
] as const;

const storageKey = () => tenantKey("dev-user-key");
const saved = () => {
  try {
    return window.localStorage.getItem(storageKey()) ?? "";
  } catch {
    return "";
  }
};

/** Act as a demo user: the sidebar, pages, buttons and data follow their roles. */
export function UserSwitcher() {
  const { user, override } = useSession();
  const [busy, setBusy] = useState("");
  // The users listed are the current school's.
  useSyncExternalStore(subscribeTenant, currentSchoolId);
  const current = override === "dev" ? saved() : "";

  const choose = async (key: string) => {
    setBusy(key);
    try {
      if (!key) {
        setDevUser(null);
        return;
      }
      const { accessService } = await import("@/services/accessService");
      const found = (await accessService.getDemoUsers()).find((d) => d.key === key);
      if (!found) return;
      // Signed out, or in the platform console: sign in as that account.
      if (MOCK_AUTH && getMockSession()?.scope !== "school") {
        actAsSchoolUser(currentSchoolId(), found.userId);
        goTo("/");
        return;
      }
      const subject = await accessService.getSubject(found.userId);
      try {
        window.localStorage.setItem(storageKey(), key);
      } catch {
        // The highlight just isn't remembered.
      }
      setDevUser(subject);
      window.dispatchEvent(new Event("app:go-home"));
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="space-y-2 border-t border-border pt-4">
      <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-fg-muted">
        <UserCog className="h-3.5 w-3.5" aria-hidden />
        Current user
      </p>
      {/* Plain buttons: a sliding indicator that moved keeps the panel's exit animation from finishing. */}
      <div role="group" aria-label="Current user" className="flex flex-wrap gap-1.5">
        <Button size="xs" variant={!override ? "soft" : "outline"} aria-pressed={!override} onClick={() => void choose("")}>
          Signed-in account
        </Button>
        {DEMO.map((d) => (
          <Button key={d.key} size="xs" variant={current === d.key ? "soft" : "outline"} aria-pressed={current === d.key} loading={busy === d.key} onClick={() => void choose(d.key)}>
            {d.label}
          </Button>
        ))}
      </div>
      <p className="text-xs text-fg-muted" aria-live="polite">
        Acting as {user.name}
      </p>
    </div>
  );
}
