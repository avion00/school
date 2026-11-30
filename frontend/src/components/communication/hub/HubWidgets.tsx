import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Bell,
  CalendarDays,
  CalendarPlus,
  Cake,
  ClipboardList,
  FileText,
  Filter,
  Inbox,
  Mail,
  Megaphone,
  MessageSquareText,
  MessagesSquare,
  Settings2,
  Smartphone,
  Sparkles,
  Umbrella,
  Zap,
} from "lucide-react";

import { DeliveryFunnel } from "@/components/communication/CommBits";
import { EVENT_CATEGORY, NOTICE_CATEGORY, commPaths, fmtCount, inboxTime, shortDate } from "@/components/communication/meta";
import { RingChart } from "@/components/charts/RingChart";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { AvatarGroup } from "@/components/ui/avatar-group";
import { PersonAvatar } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { ListSkeleton } from "@/components/ui/ListItem";
import { ModuleActionCard } from "@/components/ui/ModuleActionCard";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusChip, TrendChip } from "@/components/ui/StatusChip";
import {
  useAutomationToday,
  useCommNow,
  useCommOverview,
  useConversations,
  useDeliveryFunnel,
  useInboxCounts,
  useRecentNotices,
  useUpcoming,
} from "@/hooks/communication/useCommunication";
import { cn } from "@/lib/utils";
import type { AutomationTodayItem } from "@/services/messagingService";

const rowLink = "flex items-center gap-3 rounded-control px-1 py-2.5 text-sm text-fg transition-colors duration-fast hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60";

/* ── KPI row ──────────────────────────────────────────────────────────── */

export function HubKpis() {
  const overview = useCommOverview();
  const counts = useInboxCounts();
  const unread = useConversations("unread", "");
  return (
    <AsyncContent
      query={overview}
      frame={(n) => <Card className="p-card">{n}</Card>}
      skeleton={
        <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <KpiCardSkeleton key={i} />
          ))}
        </div>
      }
    >
      {(o) => {
        const credits = o.credits;
        const weeks = Math.max(1, Math.round(credits.runwayDays / 7));
        const runwayPct = Math.min(100, Math.round((credits.balance / (credits.balance + credits.usedThisMonth)) * 100));
        return (
          <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              highlighted
              icon={MessagesSquare}
              label="Messages This Month"
              value={o.messages.value}
              format={fmtCount}
              arrow={{ label: "Open campaigns", to: commPaths.campaigns() }}
              footer={
                <p className="inline-block rounded-pill bg-surface/15 px-3 py-1 text-body font-medium text-primary-foreground">
                  {o.messages.split.map((s) => `${s.channel === "app" ? "App" : s.channel === "sms" ? "SMS" : "Email"} ${s.pct}%`).join(" · ")}
                </p>
              }
            />
            <KpiCard
              icon={Smartphone}
              label="Read Rate"
              arrow={{ label: "Open the delivery report", to: commPaths.campaigns() }}
              body={
                <div className="mt-card-body flex flex-wrap items-center gap-4">
                  <RingChart value={o.readRate.value} label={`Read rate ${o.readRate.value}%`} showValue size="lg" thickness={8} />
                  <TrendChip value={`${Math.abs(o.readRate.delta)}%`} direction={o.readRate.delta >= 0 ? "up" : "down"} suffix="vs Oct" />
                </div>
              }
            />
            <KpiCard
              icon={Inbox}
              label="Unread in Inbox"
              value={counts.data?.unread ?? 0}
              arrow={{ label: "Open inbox", to: commPaths.inbox({ tab: "unread" }) }}
              footer={
                <div className="flex flex-wrap items-center gap-3">
                  <AvatarGroup size="sm" maxVisible={3} items={(unread.data ?? []).map((c) => ({ id: c.id, name: c.parentName }))} />
                  {!!counts.data?.urgent && (
                    <Link to={commPaths.inbox({ tab: "urgent" })} className="rounded-pill focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
                      <StatusChip tone="urgent" size="md">
                        {counts.data.urgent} urgent
                      </StatusChip>
                    </Link>
                  )}
                </div>
              }
            />
            <KpiCard
              icon={MessageSquareText}
              label="SMS Credits"
              value={credits.balance}
              format={fmtCount}
              unit="left"
              arrow={{ label: "Buy SMS credits", to: `${commPaths.campaigns()}?buy=1` }}
              footer={
                <div className="space-y-2">
                  <ProgressBar value={runwayPct} label={`${runwayPct}% of this month's credits left`} />
                  <p className="text-xs text-fg-muted">≈ {weeks} week{weeks === 1 ? "" : "s"} at current use ({fmtCount(credits.dailyAverage)}/school day)</p>
                </div>
              }
            />
          </div>
        );
      }}
    </AsyncContent>
  );
}

/* ── Funnel ───────────────────────────────────────────────────────────── */

export function FunnelCard() {
  const [days, setDays] = useState<"7" | "30">("7");
  const query = useDeliveryFunnel(Number(days) as 7 | 30);
  return (
    <Card
      title={`Delivery Funnel — last ${days} days`}
      icon={Filter}
      className="h-full"
      actions={<SegmentedControl ariaLabel="Range" size="sm" value={days} onChange={(v) => setDays(v as "7" | "30")} options={[{ value: "7", label: "7D" }, { value: "30", label: "30D" }]} />}
    >
      <AsyncContent query={query} compact skeleton={<ListSkeleton rows={4} trailing={false} />} empty={{ title: "Nothing sent yet", icon: Megaphone }}>
        {(steps) => <DeliveryFunnel key={days} steps={steps} hint={{ acted: "(RSVP, fee paid…)" }} />}
      </AsyncContent>
    </Card>
  );
}

/* ── Inbox preview ────────────────────────────────────────────────────── */

export function InboxPreviewCard() {
  const query = useConversations("all", "");
  const now = useCommNow();
  return (
    <Card
      title="Inbox"
      icon={MessagesSquare}
      className="h-full"
      actions={
        <Link to={commPaths.inbox()} className="inline-flex items-center gap-1 rounded-pill text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
          Open Inbox <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      }
    >
      <AsyncContent query={query} compact skeleton={<ListSkeleton rows={4} />} empty={{ title: "No conversations", icon: Inbox }}>
        {(list) => (
          <ul className="divide-y divide-border">
            {list
              .filter((c) => c.status === "open")
              .slice(0, 4)
              .map((c) => (
                <li key={c.id}>
                  <Link to={commPaths.inbox({ c: c.id })} className={cn(rowLink, "py-2")}>
                    <PersonAvatar name={c.parentName} size="md" />
                    <span className="min-w-0 flex-1">
                      <span className={cn("block truncate", c.unread ? "font-semibold" : "font-medium")}>
                        {c.parentName} <span className="font-normal text-fg-muted">({c.studentName.split(" ")[0]}, {c.classLabel})</span>
                      </span>
                      <span className="block truncate text-xs text-fg-muted">{c.lastMessage}</span>
                    </span>
                    {c.urgent && <StatusChip tone="urgent">Urgent</StatusChip>}
                    {c.toneFlag === "upset" && (
                      <StatusChip tone="ai">
                        <Sparkles className="h-3 w-3" aria-hidden />
                        Upset tone
                      </StatusChip>
                    )}
                    <span className="w-16 shrink-0 text-right text-xs text-fg-muted">{inboxTime(c.lastMessageAt, now)}</span>
                    <span className={cn("h-2 w-2 shrink-0 rounded-pill", c.unread ? "bg-primary" : "bg-transparent")} aria-label={c.unread ? `${c.unread} unread` : undefined} />
                  </Link>
                </li>
              ))}
          </ul>
        )}
      </AsyncContent>
    </Card>
  );
}

/* ── Recent notices ───────────────────────────────────────────────────── */

export function RecentNoticesCard() {
  const query = useRecentNotices(3);
  return (
    <Card
      title="Recent Notices"
      icon={Megaphone}
      className="h-full"
      actions={
        <Link to={commPaths.notices()} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
          View all <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      }
    >
      <AsyncContent query={query} compact skeleton={<ListSkeleton rows={3} />} empty={{ title: "No notices yet", icon: Megaphone }}>
        {(list) => (
          <ul className="space-y-1">
            {list.map((n) => (
              <li key={n.id}>
                <Link to={commPaths.notice(n.id)} className={rowLink}>
                  <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-pill", n.pinned ? "bg-primary-soft text-primary" : "bg-surface-muted text-fg-muted")}>
                    <Megaphone className="h-4 w-4" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1 truncate font-medium" title={n.title}>{n.title}</span>
                  <StatusChip tone={NOTICE_CATEGORY[n.category].tone} className="hidden sm:inline-flex">{NOTICE_CATEGORY[n.category].label}</StatusChip>
                  <span className="flex w-24 shrink-0 items-center gap-2">
                    <ProgressBar value={n.readPct} label={`${n.readPct}% read`} size="xs" className="flex-1" />
                    <span className="text-xs tabular text-fg">{n.readPct}%</span>
                  </span>
                  <span className="w-12 shrink-0 text-right text-xs text-fg-muted">{shortDate(n.publishAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </AsyncContent>
    </Card>
  );
}

/* ── Upcoming ─────────────────────────────────────────────────────────── */

export function UpcomingCard() {
  const query = useUpcoming(4);
  return (
    <Card title="Upcoming" icon={CalendarDays} className="h-full" arrow={{ label: "Open the calendar", to: commPaths.calendar() }}>
      <AsyncContent query={query} compact skeleton={<ListSkeleton rows={3} />} empty={{ title: "Nothing coming up", icon: CalendarDays }}>
        {(list) => (
          <ul className="space-y-1">
            {list.map((e) => (
              <li key={e.id}>
                <Link to={e.holidayId ? commPaths.holidays() : commPaths.event(e.id)} className={cn(rowLink, "items-start")}>
                  <span className={cn("mt-1.5 h-2.5 w-2.5 shrink-0 rounded-pill", EVENT_CATEGORY[e.category].dot)} aria-hidden />
                  <span className="min-w-0">
                    <span className="block font-medium">
                      {shortDate(e.start)} · {e.title}
                      {e.end !== e.start && <span className="font-normal text-fg-muted"> → {shortDate(e.end)}</span>}
                    </span>
                    <span className="block text-xs text-fg-muted">
                      {EVENT_CATEGORY[e.category].label} · {e.holidayId ? "Holiday" : e.audienceLabel}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </AsyncContent>
    </Card>
  );
}

/* ── Automation today ─────────────────────────────────────────────────── */

const AUTO_ICON: Record<AutomationTodayItem["icon"], typeof Mail> = { absence: Mail, fee: Bell, fallback: MessageSquareText, birthday: Cake, event: CalendarDays, other: Settings2 };

export function AutomationTodayCard() {
  const query = useAutomationToday();
  return (
    <Card
      title="Automation Today"
      icon={Settings2}
      className="h-full"
      actions={
        <StatusChip tone="success" size="md">
          <Settings2 className="h-3.5 w-3.5" aria-hidden />
          Auto
        </StatusChip>
      }
    >
      <AsyncContent query={query} compact skeleton={<ListSkeleton rows={4} trailing={false} />}>
        {(items) => (
          <ul className="space-y-0.5">
            {items.map((a) => {
              const Icon = AUTO_ICON[a.icon];
              return (
                <li key={a.id}>
                  <Link to={commPaths.automations("automations", a.automationId ?? undefined)} className={rowLink}>
                    <Icon className="h-5 w-5 shrink-0 text-primary" aria-hidden />
                    <span>
                      <strong className="font-semibold tabular text-fg">{fmtCount(a.count)}</strong> {a.text}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </AsyncContent>
    </Card>
  );
}

/* ── Quick actions ────────────────────────────────────────────────────── */

const QUICK = [
  { title: "New Notice", icon: FileText, to: commPaths.compose({ type: "notice" }) },
  { title: "Send SMS", icon: MessageSquareText, to: commPaths.compose({ type: "sms" }) },
  { title: "Create Event", icon: CalendarPlus, to: commPaths.calendar({ create: "1" }) },
  { title: "Add Holiday", icon: Umbrella, to: commPaths.holidays({ add: "1" }) },
  { title: "New Survey", icon: ClipboardList, to: commPaths.surveys({ create: "1" }) },
  { title: "Templates", icon: Zap, to: commPaths.automations("templates") },
];

export function QuickActions() {
  return (
    <Card title="Quick Actions" icon={Zap}>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {QUICK.map((q) => (
          <li key={q.title}>
            <ModuleActionCard layout="tile" icon={q.icon} title={q.title} to={q.to} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

