import {
  AlertTriangle,
  BellRing,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Layers,
  LayoutGrid,
  Radio,
  Repeat2,
  SlidersHorizontal,
  Sparkles,
  Table2,
  Users,
  UsersRound,
  Wand2,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { AIInsightCard } from "@/components/ai/AIInsightCard";
import { AI_ICON } from "@/components/ai/aiIcons";
import { HorizontalBarChart } from "@/components/charts/HorizontalBarChart";
import { LiveBadge } from "@/components/live/Live";
import { HappeningNowStrip } from "@/components/timetable/HappeningNowStrip";
import { SubjectDot } from "@/components/timetable/LessonBlock";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { AvatarGroup } from "@/components/ui/avatar-group";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { ListSkeleton } from "@/components/ui/ListItem";
import { ModuleActionCard } from "@/components/ui/ModuleActionCard";
import { ScheduleTimeline, type ScheduleSlot } from "@/components/ui/ScheduleTimeline";
import { ChartSkeleton, Skeleton } from "@/components/ui/skeleton";
import { StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { useHappeningNow, useTimetableOverview, useTimetableSuggestions } from "@/hooks/timetable/useTimetable";
import { useTimetableAiAction } from "@/hooks/timetable/useTimetableAiAction";
import { formatTime, toMinutes } from "@/lib/attendance";
import { subjectFillClass } from "@/lib/timetable/subjectColors";

const KPI_GRID = "grid gap-grid sm:grid-cols-2 xl:grid-cols-4";

/* ── KPIs ─────────────────────────────────────────────────────────────── */

export function HubKpis({ date }: { date: string }) {
  const query = useTimetableOverview(date);
  return (
    <AsyncContent
      query={query}
      skeleton={<div className={KPI_GRID}>{Array.from({ length: 4 }, (_, i) => <KpiCardSkeleton key={i} />)}</div>}
      isEmpty={(o) => !o || !o.published}
      frame={(n) => <Card className="p-card">{n}</Card>}
      empty={{ title: "No timetable yet", description: "Generate one from the teaching assignments in a few seconds.", icon: CalendarDays }}
    >
      {(o) =>
        o && (
          <div className={KPI_GRID}>
            <StaggerItem>
              <KpiCard
                highlighted
                label="Status"
                icon={CheckCircle2}
                value="Published"
                valueSize="md"
                valueCaption={`v${o.published?.number} · ${o.sections} classes · ${o.teachers} teachers`}
                footer={o.hasDraft ? <StatusChip tone="warning">Draft with unpublished changes</StatusChip> : <StatusChip tone="success" dot>Live for everyone</StatusChip>}
                arrow={{ label: "Open class timetables", to: "/timetable/class" }}
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                label="Periods This Week"
                icon={LayoutGrid}
                value={o.periodsThisWeek}
                sparkline={o.periodsTrend}
                sparklineArea
                trend={{ value: Math.abs(o.periodsDelta), direction: o.periodsDelta >= 0 ? "up" : "down", suffix: "vs last week" }}
                arrow={{ label: "Open the master timetable", to: "/timetable/master" }}
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                label="Conflicts"
                icon={AlertTriangle}
                tone={o.conflicts ? "danger" : "default"}
                value={o.conflicts}
                footer={
                  o.conflicts ? (
                    <StatusChip tone="danger">Needs fixing</StatusChip>
                  ) : (
                    <StatusChip tone="success" className="gap-1">
                      <Check className="h-3.5 w-3.5" aria-hidden />
                      All clear
                    </StatusChip>
                  )
                }
                arrow={{ label: "Open the master timetable", to: "/timetable/master" }}
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                label="Today's Changes"
                icon={Repeat2}
                value={o.todaysChanges.total}
                footer={
                  <div className="flex flex-wrap items-center gap-2">
                    {o.todaysChanges.people.length > 0 && <AvatarGroup size="xs" maxVisible={4} items={o.todaysChanges.people.map((p) => ({ id: p.id, name: p.name, imageUrl: p.photoUrl ?? undefined }))} />}
                    <span className="text-xs text-fg-muted">
                      {o.todaysChanges.substitutions} {o.todaysChanges.substitutions === 1 ? "substitution" : "substitutions"} · {o.todaysChanges.roomChanges} room {o.todaysChanges.roomChanges === 1 ? "change" : "changes"}
                    </span>
                  </div>
                }
                arrow={{ label: "Open today's adjustments", to: `/timetable/adjustments?date=${date}` }}
              />
            </StaggerItem>
          </div>
        )
      }
    </AsyncContent>
  );
}

/* ── Happening now ────────────────────────────────────────────────────── */

export function HappeningNowCard() {
  const navigate = useNavigate();
  const now = useHappeningNow();
  return (
    <Card title="Happening Now" icon={Radio} className="h-full" actions={<LiveBadge />} arrow={{ label: "Open the master timetable", to: "/timetable/master" }}>
      <AsyncContent query={now} skeleton={<Skeleton className="h-36 rounded-tile" />} isEmpty={(n) => !n} empty={{ title: "No timetable yet", icon: Radio }}>
        {(n) => n && <HappeningNowStrip now={n} onLessonClick={(l) => navigate(`/timetable/class/${l.classId}/${l.sectionId}`)} />}
      </AsyncContent>
    </Card>
  );
}

/* ── Today's bell schedule ────────────────────────────────────────────── */

export function TodayBellCard({ date }: { date: string }) {
  const overview = useTimetableOverview(date);
  const now = useHappeningNow();
  return (
    <Card
      title="Today's Bell Schedule"
      icon={BellRing}
      className="h-full"
      actions={overview.data ? <StatusChip tone="brand">{overview.data.schedule.name}</StatusChip> : undefined}
      arrow={{ label: "Open the bell schedule", to: `/timetable/bell-schedule?schedule=${overview.data?.schedule.id ?? ""}` }}
    >
      <AsyncContent query={overview} skeleton={<ListSkeleton rows={6} trailing={false} />} isEmpty={(o) => !o} empty={{ title: "No bell schedule", icon: BellRing }}>
        {(o) => {
          if (!o) return null;
          const slots = [...o.schedule.slots].sort((a, b) => a.order - b.order);
          let n = 0;
          const items: ScheduleSlot[] = slots.map((s) => ({
            id: s.id,
            label: s.type === "class" ? `P${++n}` : s.name,
            time: formatTime(s.start),
            title: "",
            kind: s.type === "class" ? "class" : "break",
            detail: s.type === "class" ? `until ${formatTime(s.end)} · ${toMinutes(s.end) - toMinutes(s.start)} min` : undefined,
          }));
          return <ScheduleTimeline orientation="vertical" label={`${o.schedule.name} bell schedule`} slots={items} currentId={now.data?.date === date ? (now.data?.slot?.id ?? null) : null} />;
        }}
      </AsyncContent>
    </Card>
  );
}

/* ── Subject load ─────────────────────────────────────────────────────── */

export function SubjectLoadCard({ date }: { date: string }) {
  const overview = useTimetableOverview(date);
  return (
    <Card title="Subject Load" subtitle="Periods per class each week" icon={Layers} className="h-full">
      <AsyncContent query={overview} skeleton={<ChartSkeleton />} isEmpty={(o) => !o?.subjectLoad.length} empty={{ title: "No subjects yet", icon: Layers }}>
        {(o) =>
          o && (
            <HorizontalBarChart
              title="Periods per class each week, by subject"
              data={[...o.subjectLoad]
                .sort((a, b) => b.perWeek - a.perWeek)
                .map((x) => ({ id: x.subject.id, label: x.subject.name, value: x.perWeek, fillClassName: subjectFillClass(x.subject.colorIndex), marker: <SubjectDot colorIndex={x.subject.colorIndex} /> }))}
              formatValue={(v) => `${v}`}
            />
          )
        }
      </AsyncContent>
    </Card>
  );
}

/* ── Teachers free now ────────────────────────────────────────────────── */

export function FreeNowCard({ date }: { date: string }) {
  const navigate = useNavigate();
  const overview = useTimetableOverview(date);
  return (
    <Card title="Teachers Free Now" icon={UsersRound} className="h-full" arrow={{ label: "Open teacher free / busy", to: "/timetable/teachers?view=all" }}>
      <AsyncContent
        query={overview}
        skeleton={<ListSkeleton rows={5} />}
        isEmpty={(o) => !o?.freeNow.length}
        empty={{ title: "Nobody is free right now", description: "Outside a class period everyone shows as free.", icon: UsersRound }}
      >
        {(o) =>
          o && (
            <ul className="divide-y divide-border">
              {o.freeNow.slice(0, 5).map(({ teacher, freeUntil }) => (
                <li key={teacher.id} className="flex items-center gap-3 py-2.5">
                  <PersonAvatar name={teacher.name} src={teacher.photoUrl} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-fg">{teacher.name}</p>
                    <p className="flex items-center gap-1 text-xs text-fg-muted">
                      <Clock className="h-3 w-3" aria-hidden />
                      {freeUntil ? `Free until ${formatTime(freeUntil)}` : "Free for the rest of the day"}
                    </p>
                  </div>
                  <Button size="xs" variant="outline" shape="pill" onClick={() => navigate(`/timetable/adjustments?date=${date}&assign=${teacher.id}`)} aria-label={`Assign ${teacher.name} to cover a period`}>
                    Assign
                  </Button>
                </li>
              ))}
            </ul>
          )
        }
      </AsyncContent>
    </Card>
  );
}

/* ── AI suggestions ───────────────────────────────────────────────────── */

export function TimetableSuggestionsCard({ date, sectionId, teacherId, title = "AI Suggestions", className }: { date: string; sectionId?: string; teacherId?: string; title?: string; className?: string }) {
  const suggestions = useTimetableSuggestions({ date, sectionId, teacherId });
  const run = useTimetableAiAction();
  return (
    <AIInsightCard
      title={title}
      className={className ?? "h-full"}
      loading={suggestions.isPending}
      error={suggestions.isError ? { onRetry: () => void suggestions.refetch() } : undefined}
      generatedAt={suggestions.dataUpdatedAt ? new Date(suggestions.dataUpdatedAt).toISOString() : null}
      dismissOnDone
      items={(suggestions.data ?? []).map((i) => ({
        id: i.id,
        icon: AI_ICON[i.icon] ?? Sparkles,
        text: i.text,
        actionLabel: i.action?.label,
        doneLabel: i.action?.kind === "navigate" ? undefined : "Done",
        onAction: i.action
          ? () =>
              run(i).catch((e: unknown) => {
                toast.error(e instanceof Error ? e.message : "Couldn't do that. Please try again.");
                throw e;
              })
          : undefined,
      }))}
    />
  );
}

/* ── Quick actions ────────────────────────────────────────────────────── */

const QUICK: { to: string; icon: LucideIcon; title: string }[] = [
  { to: "/timetable/class", icon: Layers, title: "Class Timetable" },
  { to: "/timetable/generate", icon: Wand2, title: "Generate" },
  { to: "/timetable/teachers", icon: Users, title: "Teacher Timetable" },
  { to: "/timetable/master", icon: Table2, title: "Master View" },
  { to: "/timetable/bell-schedule", icon: BellRing, title: "Bell Schedule" },
  { to: "/settings/timetable", icon: SlidersHorizontal, title: "Rules" },
];

export function QuickActionsCard() {
  return (
    <Card title="Quick Actions" icon={Zap}>
      <nav aria-label="Timetable quick actions" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {QUICK.map((q) => (
          <ModuleActionCard key={q.to} layout="tile" {...q} />
        ))}
      </nav>
    </Card>
  );
}
