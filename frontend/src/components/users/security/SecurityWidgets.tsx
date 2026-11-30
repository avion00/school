import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BellRing, CheckCircle2, Clock, Laptop, LogOut, MonitorSmartphone, ShieldAlert, ShieldCheck, Smartphone, UserX, type LucideIcon } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { withTwoStep } from "@/components/access/twoStep";
import { useCan, useSession } from "@/components/access/useAccess";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Drawer } from "@/components/ui/drawer";
import { EmptyState } from "@/components/ui/EmptyState";
import { SearchField } from "@/components/ui/FilterBar";
import { IconTile } from "@/components/ui/IconTile";
import { ListItem, ListSkeleton } from "@/components/ui/ListItem";
import { Pagination } from "@/components/ui/Pagination";
import type { ChipTone } from "@/components/ui/StatusChip";
import { ALERT_ACTION, lastSeen, when } from "@/components/users/meta";
import { useAccessWrite, useActiveSessions, useSecurityAlerts } from "@/hooks/access/useAccessData";
import { successCollapse } from "@/lib/motion";
import { accessService } from "@/services/accessService";
import type { AlertKind, AlertView } from "@/types/access";

const ALERT: Record<AlertKind, { icon: LucideIcon; tone: ChipTone; label: string }> = {
  "failed-attempts": { icon: ShieldAlert, tone: "danger", label: "Wrong passwords" },
  "new-device": { icon: MonitorSmartphone, tone: "warning", label: "New device" },
  "outside-hours": { icon: Clock, tone: "info", label: "Outside hours" },
  inactive: { icon: UserX, tone: "neutral", label: "Unused accounts" },
};

export function AlertsCard() {
  const query = useSecurityAlerts();
  const canEdit = useCan("users.edit");
  const navigate = useNavigate();
  const resolve = useAccessWrite(accessService.resolveAlert);
  // Resolved rows show a tick, then collapse.
  const [done, setDone] = useState<string[]>([]);

  const act = (alert: AlertView) =>
    withTwoStep("users.edit", () =>
      resolve.mutate(alert.id, {
        onSuccess: () => {
          setDone((d) => [...d, alert.id]);
          toast.success(alert.kind === "failed-attempts" ? `${alert.userName} unlocked.` : "Alert checked.");
          if (alert.kind === "inactive") navigate("/users?status=inactive");
          else if (alert.kind !== "failed-attempts" && alert.userId) navigate(`/users/${alert.userId}`);
        },
      }),
    );

  return (
    <Card title="Alerts" icon={BellRing} className="h-full">
      <AsyncContent query={query} skeleton={<ListSkeleton rows={4} />} empty={{ title: "Nothing needs your attention", icon: ShieldCheck }}>
        {(alerts) => (
          <ul aria-live="polite" aria-label="Security alerts">
            <AnimatePresence initial={false}>
              {alerts.map((a) => {
                const meta = ALERT[a.kind];
                const cleared = done.includes(a.id);
                return (
                  <motion.li key={a.id} layout variants={successCollapse} initial={false} exit="exit">
                    <ListItem
                      divided
                      leading={<IconTile icon={cleared ? CheckCircle2 : meta.icon} tone={cleared ? "success" : meta.tone} size="sm" />}
                      title={<span title={a.title}>{a.title}</span>}
                      subtitle={`${meta.label} · ${a.detail} · ${when(a.at)}`}
                      trailing={
                        canEdit && (
                          <Button variant={a.kind === "failed-attempts" ? "primary" : "soft"} size="xs" shape="pill" disabled={resolve.isPending || cleared} loading={resolve.isPending && resolve.variables === a.id} onClick={() => act(a)}>
                            {ALERT_ACTION[a.kind]}
                          </Button>
                        )
                      }
                    />
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        )}
      </AsyncContent>
    </Card>
  );
}

const PAGE = 12;

export function SessionsDrawer({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const query = useActiveSessions(open);
  const canEdit = useCan("users.edit");
  const roles = useSession().roles;
  const signOut = useAccessWrite(accessService.signOutSession);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const term = search.trim().toLowerCase();
  const all = (query.data ?? []).filter((s) => !term || s.userName.toLowerCase().includes(term) || s.device.toLowerCase().includes(term) || s.location.toLowerCase().includes(term));
  const current = Math.min(page, Math.max(1, Math.ceil(all.length / PAGE)));

  return (
    <Drawer open={open} onOpenChange={onOpenChange} title="Active Sessions" description="Devices signed in right now.">
      <div className="space-y-3 p-5">
        <SearchField value={search} onChange={(v) => { setSearch(v); setPage(1); }} label="Search sessions" placeholder="Name, device or place…" />
        <AsyncContent query={query} skeleton={<ListSkeleton rows={6} />} empty={{ title: "Nobody is signed in", icon: MonitorSmartphone }}>
          {() =>
            all.length === 0 ? (
              <EmptyState compact icon={MonitorSmartphone} title="No session matches" />
            ) : (
              <>
                <ul>
                  {all.slice((current - 1) * PAGE, current * PAGE).map((s) => (
                    <li key={s.id}>
                      <ListItem
                        divided
                        leading={<IconTile icon={s.device.includes("PC") || s.device.includes("Mac") ? Laptop : Smartphone} size="sm" tone="brand" />}
                        title={`${s.userName}${s.roleId ? ` · ${roles.find((r) => r.id === s.roleId)?.name ?? ""}` : ""}`}
                        subtitle={`${s.device} · ${s.browser} · ${s.location} · ${s.ip} · ${lastSeen(s.lastActive)}`}
                        trailing={
                          canEdit && (
                            <Button variant="outline" size="xs" shape="pill" disabled={signOut.isPending} onClick={() => withTwoStep("users.edit", () => signOut.mutate(s.id, { onSuccess: () => toast.success(`${s.userName} signed out on ${s.device}.`) }))}>
                              <LogOut aria-hidden /> Sign out
                            </Button>
                          )
                        }
                      />
                    </li>
                  ))}
                </ul>
                <Pagination page={current} pageSize={PAGE} total={all.length} onPageChange={setPage} itemLabel="sessions" />
              </>
            )
          }
        </AsyncContent>
      </div>
    </Drawer>
  );
}
