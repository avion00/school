import { ArrowRight, BarChart3, Lightbulb, Send, Star } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import { AiText } from "@/components/ai/AiBits";
import { formatDayShort, STATUS_META } from "@/components/attendance/meta";
import { PillBarChart } from "@/components/charts/ColumnChart";
import type { HeatTone } from "@/components/charts/heat";
import { HeatmapGrid } from "@/components/charts/HeatmapGrid";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ListSkeleton } from "@/components/ui/ListItem";
import { ChartSkeleton, Skeleton } from "@/components/ui/skeleton";
import { TrendChip } from "@/components/ui/StatusChip";
import { TooltipMotion } from "@/components/motion/TooltipMotion";
import { useNotifyParents, usePeriodAttendance, useStudentSpotlight } from "@/hooks/attendance/useAttendance";
import { useRegisterSuggestion } from "@/hooks/attendance/useAttendanceAi";
import { cn } from "@/lib/utils";
import type { AttendanceStatus } from "@/types/attendance";

const HEAT: Record<AttendanceStatus, HeatTone> = { present: "present", late: "late", absent: "absent", excused: "leave", holiday: "holiday" };
const DOT: Record<AttendanceStatus, string> = {
  present: "bg-attendance-present",
  late: "bg-attendance-late",
  absent: "bg-attendance-absent",
  excused: "bg-attendance-excused",
  holiday: "bg-hatch bg-surface-muted",
};
const WEEK_COLUMNS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Attendance per period today; periods not taken yet are hatched. */
export function PeriodCard({ sectionId, date }: { sectionId: string; date: string }) {
  const periods = usePeriodAttendance(sectionId, date);
  return (
    <Card title="Period-wise" icon={BarChart3} arrow={{ label: "Open reports", to: "/attendance/reports" }}>
      <AsyncContent query={periods} skeleton={<ChartSkeleton bars={7} height="h-36" />} empty={{ title: "No periods today", icon: BarChart3 }}>
        {(rows) => (
          <PillBarChart
            title="Attendance by period (percent present)"
            data={rows.map((p) => ({ label: p.label, value: p.pct, fullLabel: `Period ${p.period}` }))}
            max={100}
            valueLabels
            formatValue={(v) => `${Math.round(v)}%`}
            tone={() => "light"}
            height={130}
          />
        )}
      </AsyncContent>
    </Card>
  );
}

/** The selected student: photo, roll, attendance %, last three weeks as dots and the last five days. */
export function SpotlightCard({ studentId }: { studentId: string | null }) {
  const spot = useStudentSpotlight(studentId);
  const s = spot.data;
  return (
    <Card
      title="Student Spotlight"
      icon={Star}
      actions={
        s?.student.hasProfile ? (
          <Button asChild variant="link" size="sm" className="gap-1 px-0">
            <Link to={`/students/${s.student.id}`}>
              View Profile
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </Button>
        ) : s ? (
          <TooltipMotion label="Only students with a full profile can be opened (mock data)">
            <span tabIndex={0} className="text-body font-medium text-fg-muted">
              View Profile
            </span>
          </TooltipMotion>
        ) : null
      }
    >
      {!studentId ? (
        <p className="py-6 text-center text-body text-fg-muted">Select a student to see their attendance.</p>
      ) : (
        <AsyncContent
          query={spot}
          skeleton={
            <div className="flex gap-4" aria-hidden>
              <Skeleton className="h-28 w-24 rounded-tile" />
              <ListSkeleton rows={3} trailing={false} className="flex-1" />
            </div>
          }
        >
          {(d) =>
            d && (
              <div className="flex flex-wrap gap-5" aria-live="polite">
                <div className="flex items-center gap-4">
                  <PersonAvatar name={d.student.name} src={d.student.photoUrl} size="xl" />
                  <div>
                    <p className="text-sm font-semibold text-fg">{d.student.name}</p>
                    <p className="text-xs text-fg-muted">Roll No. {d.student.roll}</p>
                    <p className="mt-2 text-3xl font-semibold tabular text-fg">{d.pct}%</p>
                    <TrendChip value={`${Math.abs(d.deltaPct)}%`} direction={d.deltaPct >= 0 ? "up" : "down"} />
                  </div>
                </div>
                <div className="min-w-[12rem] flex-1 space-y-3">
                  <HeatmapGrid
                    title={`${d.student.name}, last three weeks`}
                    columns={WEEK_COLUMNS}
                    shape="dot"
                    legend={false}
                    minWidth="min-w-0"
                    rows={d.weeks.map((w, i) => ({
                      id: `w${i}`,
                      cells: w.map((c) => ({ key: c.date, tone: c.status ? HEAT[c.status] : "none", label: `${formatDayShort(c.date)} · ${c.status ? STATUS_META[c.status].label : "No record"}` })),
                      summary: `Week of ${formatDayShort(w[0].date)}: ${w.map((c) => (c.status ? STATUS_META[c.status].label : "no record")).join(", ")}`,
                    }))}
                  />
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-fg-muted">Last 5 days:</span>
                    <ul className="flex gap-1.5">
                      {d.last5.map((c) => (
                        <li key={c.date}>
                          <span
                            role="img"
                            aria-label={`${formatDayShort(c.date)}: ${c.status ? STATUS_META[c.status].label : "No record"}`}
                            className={cn("block h-3.5 w-3.5 rounded-pill", c.status ? DOT[c.status] : "bg-surface-muted")}
                          />
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )
          }
        </AsyncContent>
      )}
    </Card>
  );
}

/** AI suggestion for this class (e.g. a gentle note to a family), with a working Send. */
export function RegisterSuggestionCard({ sectionId }: { sectionId: string }) {
  const suggestion = useRegisterSuggestion(sectionId);
  const notify = useNotifyParents();
  const s = suggestion.data;
  const send = () => {
    const ids = (s?.action?.payload?.studentIds ?? "").split(",").filter(Boolean);
    notify.mutate(
      { studentIds: ids, reason: s?.action?.payload?.reason },
      {
        onSuccess: () => toast.success(`Note sent to ${s?.personName ?? "the student"}'s parents.`, { description: "It is tracked in Alerts & Follow-ups." }),
        onError: () => toast.error("Couldn't send the note."),
      },
    );
  };
  if (suggestion.isPending) return <Skeleton className="h-32 w-full rounded-card" />;
  if (!s) return null;
  return (
    <Card variant="ai" title="Suggestion" icon={Lightbulb}>
      <div className="flex flex-wrap items-center gap-4">
        <p className="min-w-[12rem] flex-1 text-sm text-fg" aria-live="polite">
          <AiText text={s.text} />
        </p>
        <Button permission="attendance.create" variant="ai" shape="pill" onClick={send} loading={notify.isPending} disabled={notify.isSuccess}>
          {notify.isSuccess ? "Sent" : "Send"}
          {!notify.isSuccess && <Send aria-hidden />}
        </Button>
      </div>
    </Card>
  );
}
