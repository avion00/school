/**
 * The school's help desk: every question and problem from students, parents,
 * teachers and visitors (admission inquiries) in one inbox, plus the school's
 * own requests to platform support.
 */
import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Inbox, LifeBuoy, ListFilter, Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/PageHeader";
import { NewRequestDialog, TicketRow } from "@/components/support/parts";
import { ScrollRow } from "@/components/support/ScrollRow";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { SearchField } from "@/components/ui/FilterBar";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { useSupportActions, useSupportStats, useSupportTickets } from "@/hooks/support/useSupport";
import { useUrlState } from "@/hooks/useUrlState";
import { DURATION, EASE_OUT } from "@/lib/motion";
import { CATEGORY, errorText, isOpen, ROLE, shortDuration } from "@/lib/support/meta";
import type { SupportRole, SupportStats, SupportTicketRow } from "@/types/support";

type Tab = "all" | "student" | "parent" | "teacher" | "visitor" | "platform";
type Show = "open" | "mine" | "resolved" | "all";

const SHOW: { value: Show; label: string }[] = [
  { value: "open", label: "Open" },
  { value: "mine", label: "Unassigned" },
  { value: "resolved", label: "Resolved" },
  { value: "all", label: "All requests" },
];

const TABS: { value: Tab; label: string }[] = [
  { value: "all", label: "All" },
  { value: "student", label: "Students" },
  { value: "parent", label: "Parents" },
  { value: "teacher", label: "Teachers" },
  { value: "visitor", label: "Visitors" },
  { value: "platform", label: "Platform" },
];

function inTab(row: SupportTicketRow, tab: Tab) {
  if (tab === "all") return true;
  if (tab === "platform") return row.desk === "platform";
  if (tab === "teacher") return row.requester.role === "teacher" || row.requester.role === "staff";
  return row.requester.role === tab;
}

function Kpis({ stats }: { stats: SupportStats }) {
  const needsReply = stats.unassigned;
  return (
    <Stagger className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
      <StaggerItem>
        <KpiCard highlighted label="Open Requests" value={stats.open} footer={<span className="text-body text-primary-foreground/80">{needsReply ? `${needsReply} not yet assigned` : "Everything has an owner"}</span>} />
      </StaggerItem>
      <StaggerItem>
        <KpiCard
          label="Overdue"
          value={stats.overdue}
          tone={stats.overdue ? "danger" : "default"}
          footer={<StatusChip tone={stats.overdue ? "danger" : "success"}>{stats.overdue ? "Past the reply time" : "All on time"}</StatusChip>}
        />
      </StaggerItem>
      <StaggerItem>
        <KpiCard
          label="First Reply"
          value={stats.avgFirstResponse == null ? "—" : shortDuration(stats.avgFirstResponse)}
          footer={<span className="text-body text-fg-muted">Average over the last 30 days</span>}
        />
      </StaggerItem>
      <StaggerItem>
        <KpiCard
          label="Satisfaction"
          value={stats.satisfaction == null ? "—" : `${stats.satisfaction.toFixed(1)}/5`}
          footer={<span className="text-body text-fg-muted">{stats.ratings} ratings · {stats.resolvedThisWeek} resolved this week</span>}
        />
      </StaggerItem>
    </Stagger>
  );
}

function SideCards({ stats, rows }: { stats: SupportStats; rows: SupportTicketRow[] }) {
  const roles: SupportRole[] = ["student", "parent", "teacher", "visitor"];
  const total = Math.max(1, roles.reduce((s, r) => s + stats.byRole[r] + (r === "teacher" ? stats.byRole.staff : 0), 0));
  const inquiries = rows.filter((r) => r.category === "admission" && isOpen(r.status)).length;
  return (
    <div className="space-y-grid">
      <Card title="Who's Asking" subtitle="Open requests by person">
        <ul className="space-y-3.5">
          {roles.map((r) => {
            const n = stats.byRole[r] + (r === "teacher" ? stats.byRole.staff : 0);
            return (
              <li key={r}>
                <div className="mb-1.5 flex items-center justify-between text-body">
                  <span className="text-fg">{r === "visitor" ? "Visitors" : ROLE[r].plural}</span>
                  <span className="font-semibold tabular-nums text-fg">{n}</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-pill bg-muted">
                  <motion.div className="h-full rounded-pill bg-primary" initial={{ width: 0 }} animate={{ width: `${(n / total) * 100}%` }} transition={{ duration: DURATION.slow, ease: EASE_OUT }} />
                </div>
              </li>
            );
          })}
        </ul>
        {inquiries > 0 && <p className="mt-4 rounded-card bg-primary-soft px-3 py-2 text-body text-primary">{inquiries} admission {inquiries === 1 ? "inquiry is" : "inquiries are"} waiting.</p>}
      </Card>
      <Card title="Open by Topic">
        {stats.byCategory.length ? (
          <ul className="divide-y divide-border/70">
            {stats.byCategory.slice(0, 6).map((c) => (
              <li key={c.category} className="flex items-center justify-between py-2.5 text-body first:pt-0 last:pb-0">
                <span className="text-fg">{CATEGORY[c.category].label}</span>
                <span className="rounded-pill bg-muted px-2 py-0.5 text-2xs font-semibold tabular-nums text-fg">{c.count}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-body text-fg-muted">Nothing open.</p>
        )}
      </Card>
    </div>
  );
}

export function HelpDeskPage() {
  const navigate = useNavigate();
  const [{ tab, show, q, log }, update] = useUrlState({ tab: "all", show: "open", q: "", log: "" });
  const list = useSupportTickets();
  const stats = useSupportStats();
  const { create, askPlatform } = useSupportActions();
  const [askOpen, setAskOpen] = useState(false);

  const rows = useMemo(() => list.data ?? [], [list.data]);
  const counts = useMemo(() => {
    const open = rows.filter((r) => show === "all" || (show === "resolved" ? !isOpen(r.status) : isOpen(r.status)));
    return Object.fromEntries(TABS.map((t) => [t.value, open.filter((r) => inTab(r, t.value)).length])) as Record<Tab, number>;
  }, [rows, show]);
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter(
      (r) =>
        inTab(r, tab as Tab) &&
        (show === "all" || (show === "resolved" ? !isOpen(r.status) : show === "mine" ? isOpen(r.status) && !r.assignee : isOpen(r.status))) &&
        (!needle || [r.subject, r.requester.name, r.number, r.lastMessage, r.about ?? ""].some((x) => x.toLowerCase().includes(needle))),
    );
  }, [rows, tab, show, q]);

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        title="Help Desk"
        description="Questions and problems from students, parents, teachers and visitors — answered in one place."
        actions={
          <>
            <Button size="lg" variant="outline" shape="pill" onClick={() => setAskOpen(true)}>
              <LifeBuoy aria-hidden />
              Ask Platform Support
            </Button>
            <Button size="lg" shape="pill" onClick={() => update({ log: "1" })}>
              <Plus aria-hidden />
              Log a Request
            </Button>
          </>
        }
      />

      {stats.isLoading ? (
        <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <KpiCardSkeleton key={i} />)}</div>
      ) : stats.data ? (
        <Kpis stats={stats.data} />
      ) : null}

      <div className="grid items-start gap-grid xl:grid-cols-[minmax(0,1fr)_20rem]">
        <Card className="overflow-hidden">
          <div className="space-y-4 border-b border-border/70 p-card">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
              <div className="min-w-0">
                <h2 className="text-lg font-semibold text-fg">Requests</h2>
                <p className="text-body text-fg-muted">Newest and most urgent first</p>
              </div>
              <div className="flex min-w-0 flex-1 items-center justify-end gap-2 sm:flex-none">
                <PremiumSelect
                  size="pill"
                  icon={ListFilter}
                  value={show}
                  onChange={(v) => update({ show: v })}
                  options={SHOW}
                  className="w-40 shrink-0"
                />
                <SearchField value={q} onChange={(v) => update({ q: v })} placeholder="Search requests…" className="min-w-0 flex-1 sm:w-60 sm:flex-none" />
              </div>
            </div>
            <ScrollRow>
              <SegmentedControl
                variant="pills"
                size="sm"
                countStyle="badge"
                ariaLabel="Who is asking"
                value={tab as Tab}
                onChange={(v) => update({ tab: v })}
                options={TABS.map((t) => ({ ...t, count: counts[t.value] }))}
                className="w-max flex-nowrap"
              />
            </ScrollRow>
          </div>
          {list.isLoading ? (
            <div className="space-y-3 p-card">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-20 w-full rounded-card" />)}</div>
          ) : list.isError ? (
            <ErrorState title="Couldn't load requests" description={errorText(list.error)} onRetry={() => void list.refetch()} />
          ) : shown.length === 0 ? (
            <EmptyState
              icon={Inbox}
              title={q ? "No requests match" : show === "resolved" ? "Nothing resolved yet" : "All caught up"}
              description={q ? "Try another name, title or number." : "New questions from students, parents, teachers and visitors show up here."}
            />
          ) : (
            <AnimatePresence initial={false}>
              <motion.ul key={`${tab}-${show}`} className="divide-y divide-border/70" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: DURATION.fast }}>
                {shown.map((r) => (
                  <li key={r.id}>
                    <TicketRow row={r} onOpen={() => navigate(`/help/tickets/${r.id}`)} />
                  </li>
                ))}
              </motion.ul>
            </AnimatePresence>
          )}
        </Card>
        {stats.data && <SideCards stats={stats.data} rows={rows} />}
      </div>

      <NewRequestDialog
        open={log === "1"}
        onClose={() => update({ log: "" })}
        role="admin"
        desk
        busy={create.isPending}
        onSubmit={(input) =>
          create.mutate(input, {
            onSuccess: (row) => {
              toast.success(`${row.number} logged for ${row.requester.name}.`);
              update({ log: "" });
              navigate(`/help/tickets/${row.id}`);
            },
            onError: (e) => toast.error(errorText(e)),
          })
        }
      />
      <NewRequestDialog
        open={askOpen}
        onClose={() => setAskOpen(false)}
        role="admin"
        platform
        busy={askPlatform.isPending}
        onSubmit={(input) =>
          askPlatform.mutate(input, {
            onSuccess: (row) => {
              toast.success(`${row.number} sent to platform support.`);
              setAskOpen(false);
              navigate(`/help/tickets/${row.id}`);
            },
            onError: (e) => toast.error(errorText(e)),
          })
        }
      />
    </div>
  );
}
