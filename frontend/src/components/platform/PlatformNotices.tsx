/**
 * What the platform shows inside a school: the emergency "changes paused"
 * banner, announcements for this person (Platform Settings → Maintenance &
 * Announcements) and, for School Admins, planned maintenance and new policy
 * versions to accept (Platform Settings → Legal & Policies).
 */
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Construction, ExternalLink, Info, Megaphone, PauseCircle, ScrollText, TriangleAlert, X } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import { useSession } from "@/components/access/useAccess";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import { useTenant } from "@/hooks/useTenant";
import { announcementFor, DEFAULT_MAINTENANCE, LEGAL_DOCS, maintenanceState, pendingAcceptances, type Announcement, type MaintenanceWindow } from "@/lib/settings/platform/ops";
import { formatDate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { platformLocalMinute, platformNow, platformSetting, subscribeEnforced } from "@/services/platform/enforcedRules";
import { acceptLegal, countAnnouncementView, dismissAnnouncement } from "@/services/platform/platformOpsService";
import { opsState, opsVersion, subscribeOps } from "@/services/platform/platformOpsStore";

function useOps() {
  useSyncExternalStore(subscribeOps, opsVersion, opsVersion);
  // Announcements start and end with the platform clock (dev time travel included).
  useSyncExternalStore(subscribeEnforced, () => platformNow().slice(0, 15), () => "");
  return opsState();
}

const TONE = {
  info: { box: "border-info/25 bg-info-soft", icon: Info, iconCls: "text-info" },
  release: { box: "border-primary/25 bg-primary-soft", icon: Megaphone, iconCls: "text-primary" },
  warning: { box: "border-warning/40 bg-warning-soft", icon: TriangleAlert, iconCls: "text-warning" },
} as const;

function AnnouncementBar({ a, userId }: { a: Announcement; userId: string }) {
  const tone = TONE[a.type];
  useEffect(() => countAnnouncementView(userId, a.id), [userId, a.id]);
  return (
    <div role="status" className={cn("mx-4 mt-2 flex flex-wrap items-start gap-3 rounded-tile border px-4 py-2.5 text-sm text-fg md:mx-6 print:hidden", tone.box)}>
      <tone.icon aria-hidden className={cn("mt-0.5 h-4 w-4 shrink-0", tone.iconCls)} />
      <p className="min-w-0 flex-1">
        <span className="font-semibold">{a.title}</span> <span className="text-fg-muted">{a.message}</span>
        {a.link && (
          <a href={a.link} target="_blank" rel="noreferrer" className="ml-2 inline-flex items-center gap-1 font-medium text-primary hover:underline">
            Read more
            <ExternalLink aria-hidden className="h-3.5 w-3.5" />
          </a>
        )}
      </p>
      {a.dismissible && <IconButton icon={X} label={`Close “${a.title}”`} size="sm" variant="ghost" onClick={() => dismissAnnouncement(userId, a.id)} />}
    </div>
  );
}

/** School Admins hear about planned platform maintenance before it starts. */
function MaintenancePlanned({ schoolId }: { schoolId: string }) {
  const minute = useSyncExternalStore(subscribeEnforced, platformLocalMinute, () => "");
  const w: MaintenanceWindow = platformSetting("maintenance.window", DEFAULT_MAINTENANCE);
  if (!w.notifyBefore || maintenanceState(w, schoolId, minute) !== "upcoming") return null;
  const local = (v: string) => formatDateTime(new Date(v).toISOString());
  return (
    <div role="status" className="mx-4 mt-2 flex items-start gap-3 rounded-tile border border-warning/40 bg-warning-soft px-4 py-2.5 text-sm text-fg md:mx-6 print:hidden">
      <Construction aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
      <p className="min-w-0 flex-1">
        <span className="font-semibold">Maintenance is planned</span>{" "}
        <span className="text-fg-muted">
          {w.message} From {local(w.from)}
          {w.until ? ` until ${local(w.until)}` : ""}.
        </span>
      </p>
    </div>
  );
}

function PolicyPrompt({ onLogout }: { onLogout: () => void }) {
  const ops = useOps();
  const { user } = useSession();
  const { schoolId } = useTenant();
  const isAdmin = user.roles.some((r) => r.roleId === "school-admin");
  const docs = useMemo(() => Object.fromEntries(Object.entries(ops.legal).map(([id, d]) => [id, d.versions])), [ops.legal]);
  const pending = isAdmin ? pendingAcceptances(docs, ops.acceptances, user.id) : [];
  const [busy, setBusy] = useState(false);
  if (!pending.length) return null;
  const accept = () => {
    setBusy(true);
    acceptLegal(schoolId, pending.map((p) => ({ docId: p.docId, version: p.version.version })));
    toast.success("Thank you. Your acceptance is recorded.");
    setBusy(false);
  };
  return (
    <Dialog open onOpenChange={() => undefined}>
      <DialogContent className="max-w-lg [&>button:last-child]:hidden" onEscapeKeyDown={(e) => e.preventDefault()} onPointerDownOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ScrollText aria-hidden className="h-5 w-5 text-primary" />
            Updated {pending.length === 1 ? "policy" : "policies"}
          </DialogTitle>
          <DialogDescription>As your school's admin, please read and accept {pending.length === 1 ? "this update" : "these updates"} to keep using SchoolOS.</DialogDescription>
        </DialogHeader>
        <ul className="space-y-2">
          {pending.map((p) => (
            <li key={p.docId} className="rounded-tile border border-border bg-surface-muted/50 px-3 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-fg">
                  {LEGAL_DOCS.find((d) => d.id === p.docId)!.title} · version {p.version.version}
                </span>
                <Link to={`/legal/${p.docId}`} target="_blank" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
                  Read
                  <ExternalLink aria-hidden className="h-3.5 w-3.5" />
                </Link>
              </div>
              <p className="mt-0.5 text-xs text-fg-muted">
                {formatDate(p.version.publishedAt)} · {p.version.summary}
              </p>
            </li>
          ))}
        </ul>
        <DialogFooter>
          <Button variant="outline" onClick={onLogout}>
            Sign out
          </Button>
          <Button onClick={accept} disabled={busy}>
            I accept
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function PlatformNotices({ onLogout }: { onLogout: () => void }) {
  const ops = useOps();
  const { user } = useSession();
  const { school, schoolId, isPlatform } = useTenant();
  const now = platformNow();
  const seen = ops.dismissed[user.id] ?? [];
  const viewer = { schoolId, planId: school?.planId ?? null, roleIds: user.roles.map((r) => r.roleId) };
  const shown = ops.announcements.filter((a) => !seen.includes(a.id) && announcementFor(a, viewer, now));
  return (
    <>
      {ops.paused && (
        <div role="alert" className="mx-4 mt-2 flex items-center gap-3 rounded-tile border border-danger/30 bg-danger-soft px-4 py-2.5 text-sm text-fg md:mx-6 print:hidden">
          <PauseCircle aria-hidden className="h-4 w-4 shrink-0 text-danger" />
          <span className="min-w-0 flex-1">Changes are paused for every school while the platform team fixes a problem. You can still look things up.</span>
        </div>
      )}
      {!isPlatform && user.roles.some((r) => r.roleId === "school-admin") && <MaintenancePlanned schoolId={schoolId} />}
      {shown.map((a) => (
        <AnnouncementBar key={a.id} a={a} userId={user.id} />
      ))}
      {!isPlatform && <PolicyPrompt onLogout={onLogout} />}
    </>
  );
}
