import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { AlarmClock, Archive, BellRing, CheckCheck, CircleAlert, ClipboardCheck, MailOpen, Settings, Sunrise } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/PageHeader";
import { CATEGORY_ICON } from "@/components/notifications/meta";
import { NotificationList } from "@/components/notifications/NotificationList";
import { BarcodeStat } from "@/components/charts/BarcodeStat";
import { BulkActionBar } from "@/components/ui/BulkActionBar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState } from "@/components/ui/EmptyState";
import { SearchField } from "@/components/ui/FilterBar";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { ListSkeleton } from "@/components/ui/ListItem";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { Timeline } from "@/components/ui/Timeline";
import { useSetting } from "@/hooks/settings/useSettings";
import { useNotificationCounts, useNotificationData, useNotificationList } from "@/hooks/notifications/useNotifications";
import { useUrlState } from "@/hooks/useUrlState";
import { formatSlot } from "@/lib/format";
import { panelSwap } from "@/lib/motion";
import { ruleOf } from "@/lib/notifications/rules";
import { addDays } from "@/lib/notifications/time";
import { CATEGORIES, CATEGORY_LABEL, type Notification, type NotificationCategory } from "@/lib/notifications/types";
import { needsAction, TABS, TAB_LABEL, type NotificationTab } from "@/lib/notifications/view";
import { cn } from "@/lib/utils";

const PAGE = 30;

const EMPTY: Record<NotificationTab, { title: string; description: string }> = {
  all: { title: "You're all caught up", description: "New approvals, alerts and updates appear here." },
  action: { title: "Nothing waiting for you", description: "Requests that need your decision appear here." },
  unread: { title: "You're all caught up", description: "Everything has been read." },
  mentions: { title: "No mentions yet", description: "Messages written to you appear here." },
  archived: { title: "The archive is empty", description: "Archived and old notifications are kept here." },
};

interface Summary {
  unread: number;
  newToday: number;
  action: number;
  urgent: number;
  done: number;
  week: { urgent: number; action: number; info: number; total: number };
  waiting: { type: string; label: string; count: number; route: string; category: NotificationCategory }[];
}

const NOTHING: Summary = { unread: 0, newToday: 0, action: 0, urgent: 0, done: 0, week: { urgent: 0, action: 0, info: 0, total: 0 }, waiting: [] };

function summarise(list: Notification[], now: string): Summary {
  const weekAgo = addDays(now, -7);
  const open = list.filter((n) => !n.archivedAt && !n.heldUntil);
  const week = list.filter((n) => n.createdAt >= weekAgo);
  const waiting = new Map<string, Summary["waiting"][number]>();
  for (const n of open.filter(needsAction)) {
    const row = waiting.get(n.type) ?? { type: n.type, label: ruleOf(n.type)?.label ?? n.title, count: 0, route: n.record?.route ?? "/notifications", category: n.category };
    waiting.set(n.type, { ...row, count: row.count + 1 });
  }
  return {
    unread: open.filter((n) => !n.readAt).length,
    newToday: open.filter((n) => n.createdAt.slice(0, 10) === now.slice(0, 10)).length,
    action: open.filter(needsAction).length,
    urgent: open.filter((n) => n.priority === "urgent").length,
    done: week.filter((n) => n.resolvedAt && n.resolvedAt >= weekAgo).length,
    week: { total: week.length, urgent: week.filter((n) => n.priority === "urgent").length, action: week.filter((n) => n.priority === "action").length, info: week.filter((n) => n.priority === "info" || n.priority === "done").length },
    waiting: [...waiting.values()].sort((a, b) => b.count - a.count),
  };
}

/** Everything that needs or deserves your attention (tabs, categories and search live in the URL). */
export function NotificationsPage() {
  const [url, setUrl] = useUrlState({ tab: "all", category: "", q: "" });
  const tab: NotificationTab = TABS.includes(url.tab as NotificationTab) ? (url.tab as NotificationTab) : "all";
  const category = CATEGORIES.includes(url.category as NotificationCategory) ? (url.category as NotificationCategory) : "";
  const { data: inTab, ready, service } = useNotificationList({ tab, q: url.q });
  const shown = useMemo(() => (category ? inTab.filter((n) => n.category === category) : inTab), [inTab, category]);
  const counts = useNotificationCounts();
  const { data: summary } = useNotificationData((s) => summarise(s.mine(), s.now()), NOTHING);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [limit, setLimit] = useState(PAGE);
  useEffect(() => {
    setSelected(new Set());
    setLimit(PAGE);
  }, [tab, category, url.q]);

  const visible = shown.slice(0, limit);
  const picked = visible.filter((n) => selected.has(n.id)).map((n) => n.id);
  const categories = CATEGORIES.filter((c) => inTab.some((n) => n.category === c) || c === category);

  const bulk = (run: (ids: string[]) => void, message: string) => () => {
    run(picked);
    setSelected(new Set());
    toast.success(`${picked.length} ${message}.`);
  };

  return (
    <div className="space-y-grid">
      <PageHeader
        size="display"
        title="Notifications"
        description="Approvals, alerts and updates, all in one place."
        actions={
          <>
            <Button shape="pill" size="lg" disabled={!summary.unread} onClick={() => (service?.markAllRead(), toast.success("Everything marked as read."))}>
              <CheckCheck aria-hidden />
              Mark all read
            </Button>
            <Button asChild shape="pill" size="lg" variant="outline-primary">
              <Link to="/settings/notifications">
                <Settings aria-hidden />
                My Notifications
              </Link>
            </Button>
          </>
        }
      />

      <Stagger className="grid grid-cols-1 gap-grid sm:grid-cols-2 xl:grid-cols-4">
        {!ready ? (
          Array.from({ length: 4 }, (_, i) => <KpiCardSkeleton key={i} />)
        ) : (
          <>
            <StaggerItem>
              <KpiCard highlighted label="Unread" value={summary.unread} arrow={{ label: "Show unread", onClick: () => setUrl({ tab: "unread", category: "" }) }} footer={<StatusChip tone="neutral" className="bg-surface/15 text-primary-foreground">{summary.newToday} arrived today</StatusChip>} />
            </StaggerItem>
            <StaggerItem>
              <KpiCard label="Action needed" value={summary.action} arrow={{ label: "Show what needs action", onClick: () => setUrl({ tab: "action", category: "" }) }} footer={<StatusChip tone={summary.action ? "warning" : "success"}>{summary.action ? "Waiting for you" : "Nothing waiting"}</StatusChip>} />
            </StaggerItem>
            <StaggerItem>
              <KpiCard label="Urgent" value={summary.urgent} arrow={{ label: "Show urgent items", onClick: () => setUrl({ tab: "all", category: "" }) }} footer={<StatusChip tone={summary.urgent ? "danger" : "success"}>{summary.urgent ? "Look at these first" : "All calm"}</StatusChip>} />
            </StaggerItem>
            <StaggerItem>
              <KpiCard label="Done this week" value={summary.done} arrow={{ label: "Show the archive", onClick: () => setUrl({ tab: "archived", category: "" }) }} footer={<StatusChip tone="success">Handled</StatusChip>} />
            </StaggerItem>
          </>
        )}
      </Stagger>

      <div className="grid items-start gap-grid xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Card className="space-y-3 p-card">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="max-w-full overflow-x-auto">
              <SegmentedControl ariaLabel="Which notifications" value={tab} onChange={(t) => setUrl({ tab: t })} options={TABS.map((t) => ({ value: t, label: TAB_LABEL[t], count: counts[t] }))} />
            </div>
            <SearchField className="w-full sm:w-64" value={url.q} onChange={(q) => setUrl({ q })} placeholder="Search notifications…" label="Search notifications" />
          </div>
          {categories.length > 1 && (
            <div role="group" aria-label="Category" className="flex flex-wrap gap-1.5">
              {(["", ...categories] as const).map((c) => {
                const Icon = c ? CATEGORY_ICON[c] : null;
                return (
                  <Button key={c || "any"} size="xs" shape="pill" variant={category === c ? "primary" : "outline"} aria-pressed={category === c} onClick={() => setUrl({ category: c })}>
                    {Icon && <Icon aria-hidden />}
                    {c ? CATEGORY_LABEL[c] : "All categories"}
                  </Button>
                );
              })}
            </div>
          )}

          {/* Entrance only: waiting for an exit can freeze the switch while rows are animating. */}
            <motion.div key={`${tab}:${category}`} variants={panelSwap} initial="hidden" animate="show">
              {!ready ? (
                <ListSkeleton rows={6} />
              ) : !shown.length ? (
                url.q || category ? (
                  <EmptyState icon={BellRing} title="No notifications match" description="Try other words or another category." action={<Button variant="outline-primary" shape="pill" onClick={() => setUrl({ q: "", category: "" })}>Clear filters</Button>} />
                ) : (
                  <EmptyState icon={BellRing} {...EMPTY[tab]} />
                )
              ) : (
                <>
                  <label className="mb-2 flex w-fit cursor-pointer items-center gap-3 px-2 text-xs text-fg-muted">
                    <Checkbox
                      checked={picked.length === visible.length ? true : picked.length ? "indeterminate" : false}
                      onCheckedChange={(v) => setSelected(v === true ? new Set(visible.map((n) => n.id)) : new Set())}
                    />
                    Select all shown
                  </label>
                  {/* Rows off screen aren't laid out or painted until scrolled to. */}
                  <div className="[&_li]:[contain-intrinsic-size:auto_6rem] [&_li]:[content-visibility:auto]">
                    <NotificationList
                      items={visible}
                      now={service!.now()}
                      selected={selected}
                      onSelectedChange={(id, on) =>
                        setSelected((current) => {
                          const next = new Set(current);
                          if (on) next.add(id);
                          else next.delete(id);
                          return next;
                        })
                      }
                    />
                  </div>
                  {shown.length > limit && (
                    <div className="pt-3 text-center">
                      <Button variant="outline-primary" shape="pill" onClick={() => setLimit((l) => l + PAGE)}>
                        Show {Math.min(PAGE, shown.length - limit)} more
                      </Button>
                    </div>
                  )}
                </>
              )}
            </motion.div>
        </Card>

        <div className="space-y-grid">
          <Card title="Waiting for you" icon={ClipboardCheck}>
            {summary.waiting.length ? (
              <Timeline
                items={summary.waiting.slice(0, 6).map((w, i) => ({
                  id: w.type,
                  tone: i === 0 ? "brand" : "info",
                  aside: (
                    <span className={cn("flex w-14 flex-col items-center rounded-tile py-1.5", i === 0 ? "bg-primary-soft text-primary" : "bg-info-soft text-info")}>
                      <span className="text-lg font-semibold leading-none">{w.count}</span>
                      <span className="mt-1 text-2xs font-medium uppercase">open</span>
                    </span>
                  ),
                  title: (
                    <Link to={w.route} className="hover:text-primary hover:underline">
                      {w.label}
                    </Link>
                  ),
                  description: CATEGORY_LABEL[w.category],
                }))}
              />
            ) : (
              <EmptyState icon={ClipboardCheck} title="No approvals waiting" compact />
            )}
          </Card>

          <Card title="Last 7 days" icon={CircleAlert} subtitle={`${summary.week.total} notifications`}>
            <div className="grid grid-cols-3 divide-x divide-border">
              <BarcodeStat className="pr-3" label="Urgent" value={summary.week.urgent} tone="danger" ratio={summary.week.total ? summary.week.urgent / summary.week.total : 0} />
              <BarcodeStat className="px-3" label="Action" value={summary.week.action} tone="mixed" ratio={summary.week.total ? summary.week.action / summary.week.total : 0} />
              <BarcodeStat className="pl-3" label="Updates" value={summary.week.info} tone="neutral" />
            </div>
          </Card>

          <DigestCard />
        </div>
      </div>

      <BulkActionBar
        count={picked.length}
        onClear={() => setSelected(new Set())}
        actions={[
          { label: "Mark read", icon: MailOpen, onClick: bulk((ids) => service?.markRead(ids), "marked as read") },
          { label: "Snooze 1 h", icon: AlarmClock, onClick: bulk((ids) => service?.snooze(ids, "hour"), "snoozed for an hour") },
          tab === "archived"
            ? { label: "Restore", icon: Archive, onClick: bulk((ids) => service?.unarchive(ids), "moved back") }
            : { label: "Archive", icon: Archive, onClick: bulk((ids) => service?.archive(ids), "archived") },
        ]}
      />
    </div>
  );
}

function DigestCard() {
  const digest = useSetting("notifications.digest");
  const time = useSetting("notifications.digestTime");
  const muted = useSetting("notifications.muted");
  return (
    <Card variant="dark-pattern" className="p-card">
      <p className="flex items-center gap-2 text-title font-semibold">
        <Sunrise aria-hidden className="h-5 w-5" />
        Daily digest
      </p>
      <p className="mt-4 text-sm text-primary-foreground/80">{digest === "daily" ? "Low-priority updates arrive together at" : "Updates arrive as they happen"}</p>
      {digest === "daily" && <p className="mt-1 text-3xl font-semibold tracking-tight">{formatSlot(time)}</p>}
      <p className="mt-2 text-xs text-primary-foreground/80">{muted.length ? `${muted.length} kinds muted` : "Nothing muted"}</p>
      <Button asChild shape="pill" variant="secondary" className="mt-4 bg-surface text-primary hover:bg-surface-muted">
        <Link to="/settings/notifications?field=notifications.digest">Change</Link>
      </Button>
    </Card>
  );
}
