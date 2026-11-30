import { useState } from "react";
import { CalendarDays, LayoutGrid, Play, Table2 } from "lucide-react";
import { toast } from "sonner";

import { ClassPickerDialog } from "@/components/attendance/ClassPickerDialog";
import { ExportMenu, type ExportFormat } from "@/components/attendance/ExportMenu";
import { formatDayLong, METHOD_LABEL, REGISTER_STATE, SHIFT_LABEL } from "@/components/attendance/meta";
import { ClassCalendar, ClassGrid, ClassTable, LowestCard, StudentKpis, TrendCard } from "@/components/attendance/students/StudentWidgets";
import { PageHeader } from "@/components/layout/PageHeader";
import { PrintTable } from "@/components/print/PrintTable";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DateInput } from "@/components/ui/DateInput";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { FilterBar, SearchField } from "@/components/ui/FilterBar";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { attendanceToday, useLiveAttendance, useStudentAttendanceSummary } from "@/hooks/attendance/useAttendance";
import { usePrint } from "@/hooks/usePrint";
import { useUrlState } from "@/hooks/useUrlState";
import { downloadTable } from "@/lib/exportTable";
import type { CheckInMethod, ClassAttendanceSummary, RegisterState, Shift, TrendRange } from "@/types/attendance";

type View = "grid" | "table" | "calendar";

const VIEWS: { value: View; label: string; icon: typeof LayoutGrid }[] = [
  { value: "grid", label: "Grid", icon: LayoutGrid },
  { value: "table", label: "Table", icon: Table2 },
  { value: "calendar", label: "Calendar", icon: CalendarDays },
];
const STATES: (RegisterState | "all")[] = ["all", "completed", "in-progress", "not-marked"];
const CLASS_OPTIONS = Array.from({ length: 10 }, (_, i) => ({ value: `c${i + 1}`, label: `Class ${i + 1}` }));
const SECTION_OPTIONS = [
  { value: "all", label: "All sections" },
  { value: "A", label: "A" },
  { value: "B", label: "B" },
  { value: "C", label: "C" },
];
const DEFAULTS = { date: "", class: "", section: "", shift: "", method: "", state: "all", q: "", view: "grid", range: "30d" };

const HEADERS = ["Class", "Section", "Class teacher", "Students", "Present", "Late", "Absent", "Excused", "Attendance %", "Register"];
const rowOf = (c: ClassAttendanceSummary) => [c.className, c.section, c.teacher?.name ?? "", c.enrolled, c.present + c.late, c.late, c.absent, c.excused, c.pct, REGISTER_STATE[c.state].label];

/** Attendance › Students (design image 2). Filters, view and trend range live in the URL. */
export function StudentAttendancePage() {
  const today = attendanceToday();
  const [state, update, reset] = useUrlState(DEFAULTS);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(state.date) && state.date <= today ? state.date : today;
  const isToday = date === today;
  const view = (VIEWS.some((v) => v.value === state.view) ? state.view : "grid") as View;
  const range = (["7d", "30d", "term"].includes(state.range) ? state.range : "30d") as TrendRange;
  const regState = (STATES.includes(state.state as RegisterState) ? state.state : "all") as RegisterState | "all";
  const [picking, setPicking] = useState(false);
  const { printing, print } = usePrint();
  useLiveAttendance(isToday);

  const summary = useStudentAttendanceSummary({
    date,
    classId: state.class || undefined,
    sectionId: state.section || undefined,
    shift: (state.shift || "all") as Shift | "all",
    method: (state.method || "all") as CheckInMethod | "all",
    state: regState,
    q: state.q,
  });
  const s = summary.data;
  const classes = s?.classes ?? [];
  const holiday = s?.holiday ?? null;

  const exportClasses = (format: ExportFormat) => {
    if (!classes.length) {
      toast.info("No classes to export.");
      return;
    }
    if (format === "pdf") {
      print();
      return;
    }
    downloadTable({ filename: `student-attendance-${date}`, sheet: "Classes", headers: HEADERS, rows: classes.map(rowOf) }, format)
      .then(() => toast.success(`${classes.length} classes exported.`))
      .catch(() => toast.error("Couldn't create the file."));
  };

  const stateCounts = s?.stateCounts;
  const allCount = stateCounts ? stateCounts.completed + stateCounts["in-progress"] + stateCounts["not-marked"] : null;

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        breadcrumbs={[{ label: "Attendance", to: "/attendance" }, { label: "Students" }]}
        title="Student Attendance"
        description="See every class at a glance and drill into any section."
        actions={
          <>
            <label className="sr-only" htmlFor="student-attendance-date">
              Date
            </label>
            <DateInput id="student-attendance-date" value={date} max={today} onChange={(e) => update({ date: e.target.value === today ? "" : e.target.value })} className="w-48 [&_input]:rounded-pill" />
            <ExportMenu permission="attendance.export" onExport={exportClasses} disabled={!classes.length} />
            <Button size="lg" shape="pill" onClick={() => setPicking(true)}>
              <Play aria-hidden />
              Open Register
            </Button>
          </>
        }
      />

      <Stagger className="space-y-grid">
        {holiday ? (
          <StaggerItem>
            <Card className="p-card">
              <EmptyState
                icon={CalendarDays}
                title={`${formatDayLong(date)} is a holiday`}
                description={`${holiday.name} — no attendance is taken on this day.`}
                action={
                  <Button shape="pill" variant="outline-primary" onClick={() => update({ date: "" })}>
                    Go to today
                  </Button>
                }
              />
            </Card>
          </StaggerItem>
        ) : (
          <StudentKpis query={summary} isToday={isToday} />
        )}

        <StaggerItem>
          <Card
            title="Classes Today"
            icon={LayoutGrid}
            actions={<SegmentedControl options={VIEWS} value={view} onChange={(v) => update({ view: v })} ariaLabel="View" size="sm" iconOnly />}
          >
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <SearchField value={state.q} onChange={(q) => update({ q })} placeholder="Search class or teacher…" label="Search classes" className="w-full lg:w-72" />
                <FilterBar
                  className="flex-1"
                  filters={[
                    { key: "class", label: "Class", value: state.class, options: CLASS_OPTIONS, onChange: (v) => update({ class: v }) },
                    { key: "shift", label: "Shift", value: state.shift, options: Object.entries(SHIFT_LABEL).map(([value, label]) => ({ value, label })), onChange: (v) => update({ shift: v }) },
                    { key: "method", label: "Method", value: state.method, options: Object.entries(METHOD_LABEL).map(([value, label]) => ({ value, label: `Mostly ${label}` })), onChange: (v) => update({ method: v }) },
                  ]}
                  onClearAll={() => reset(["class", "section", "shift", "method", "state", "q"])}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <SegmentedControl
                  options={STATES.map((st) => ({
                    value: st,
                    label: st === "all" ? "All" : REGISTER_STATE[st].label,
                    count: st === "all" ? allCount : (stateCounts?.[st] ?? null),
                    tone: st === "not-marked" ? ("absent" as const) : undefined,
                  }))}
                  value={regState}
                  onChange={(v) => update({ state: v })}
                  size="md"
                  variant="pills"
                  ariaLabel="Register status"
                />
                <SegmentedControl options={SECTION_OPTIONS} value={state.section || "all"} onChange={(v) => update({ section: v === "all" ? "" : v })} ariaLabel="Section" size="sm" variant="pills" />
              </div>

              {summary.isError ? (
                <ErrorState onRetry={() => void summary.refetch()} />
              ) : view === "calendar" ? (
                <ClassCalendar date={date} classId={state.class} section={state.section} />
              ) : !summary.isPending && classes.length === 0 ? (
                <EmptyState
                  icon={LayoutGrid}
                  title={holiday ? "No registers on a holiday" : "No classes match these filters"}
                  action={
                    <Button variant="outline-primary" shape="pill" onClick={() => reset(["class", "section", "shift", "method", "state", "q"])}>
                      Clear filters
                    </Button>
                  }
                />
              ) : view === "table" ? (
                <ClassTable classes={classes} date={date} loading={summary.isPending} />
              ) : (
                <ClassGrid classes={classes} date={date} loading={summary.isPending} />
              )}
            </div>
          </Card>
        </StaggerItem>

        <div className="grid gap-grid xl:grid-cols-dash-3-2">
          <StaggerItem>
            <TrendCard range={range} onRange={(r) => update({ range: r })} classId={state.class} section={state.section} fallback={s?.classes.length ? [...s.classes].sort((a, b) => a.pct - b.pct)[0] : null} />
          </StaggerItem>
          <StaggerItem>
            <LowestCard date={date} />
          </StaggerItem>
        </div>
      </Stagger>

      <ClassPickerDialog open={picking} onOpenChange={setPicking} date={date} defaultClassId={state.class} />

      {printing && (
        <PrintTable
          title={`Student attendance — ${formatDayLong(date)}`}
          subtitle={state.class ? `Class ${state.class.slice(1)}${state.section ? ` · ${state.section}` : ""}` : "All classes"}
          summary={s ? [{ label: "Overall", value: `${s.overall.pct}%` }, { label: "Present", value: s.present.value }, { label: "Late", value: s.late.value }, { label: "Absent", value: s.absent.value }] : undefined}
          headers={HEADERS}
          rows={classes.map(rowOf)}
        />
      )}
    </div>
  );
}

