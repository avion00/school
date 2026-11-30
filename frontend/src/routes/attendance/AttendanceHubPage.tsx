import { useState } from "react";
import { Play } from "lucide-react";
import { toast } from "sonner";

import { usePermissions } from "@/components/access/useAccess";
import { ClassPickerDialog } from "@/components/attendance/ClassPickerDialog";
import { ExportMenu, type ExportFormat } from "@/components/attendance/ExportMenu";
import {
  CheckInMethodsCard,
  ClassHeatmapCard,
  HolidayNotice,
  HubInsightsCard,
  HubKpis,
  HubTicker,
  NeedsAttentionCard,
  QuickActionsCard,
  TodayByHourCard,
} from "@/components/attendance/hub/HubWidgets";
import { formatDayLong, REGISTER_STATE } from "@/components/attendance/meta";
import { PageHeader } from "@/components/layout/PageHeader";
import { PrintTable } from "@/components/print/PrintTable";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/DateInput";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { attendanceToday, useAttendanceOverview, useClassHeatmap, useLiveAttendance } from "@/hooks/attendance/useAttendance";
import { usePrint } from "@/hooks/usePrint";
import { useUrlState } from "@/hooks/useUrlState";
import { downloadTable, type ExportTable } from "@/lib/exportTable";
import type { ClassAttendanceSummary } from "@/types/attendance";

const HEADERS = ["Class", "Section", "Class teacher", "Enrolled", "Present", "Late", "Absent", "Excused", "Not marked", "Attendance %", "Register"];
const rowOf = (c: ClassAttendanceSummary) => [c.className, c.section, c.teacher?.name ?? "", c.enrolled, c.present, c.late, c.absent, c.excused, c.unmarked, c.pct, REGISTER_STATE[c.state].label];

/** Attendance › Overview (design image 1). */
export function AttendanceHubPage() {
  const today = attendanceToday();
  const schoolWide = usePermissions().access.scopes.attendance.all;
  const [state, update] = useUrlState({ date: today });
  const date = /^\d{4}-\d{2}-\d{2}$/.test(state.date) && state.date <= today ? state.date : today;
  const isToday = date === today;
  const overview = useAttendanceOverview(date);
  const classes = useClassHeatmap(date);
  const [picking, setPicking] = useState(false);
  const { printing, print } = usePrint();
  useLiveAttendance(isToday);

  const holiday = overview.data?.holiday ?? null;

  const exportSummary = (format: ExportFormat) => {
    const rows = classes.data ?? [];
    if (!rows.length) {
      toast.info("Nothing to export for this date yet.");
      return;
    }
    if (format === "pdf") {
      print();
      return;
    }
    const table: ExportTable = { filename: `attendance-summary-${date}`, sheet: "Summary", headers: HEADERS, rows: rows.map(rowOf) };
    downloadTable(table, format)
      .then(() => toast.success(`Summary for ${formatDayLong(date)} exported.`))
      .catch(() => toast.error("Couldn't create the file."));
  };

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        breadcrumbs={[{ label: "Attendance", to: "/attendance" }, { label: "Overview" }]}
        title="Attendance"
        description="Recorded automatically — you only handle the exceptions."
        actions={
          <>
            <label className="sr-only" htmlFor="attendance-hub-date">
              Date
            </label>
            <DateInput id="attendance-hub-date" value={date} max={today} onChange={(e) => update({ date: e.target.value || today })} className="w-48 [&_input]:rounded-pill" />
            <ExportMenu permission="attendance.export" onExport={exportSummary} disabled={!classes.data?.length} />
            <Button size="lg" shape="pill" onClick={() => setPicking(true)}>
              <Play aria-hidden />
              Take Attendance
            </Button>
          </>
        }
      />

      {isToday && !holiday && <HubTicker />}

      <Stagger className="space-y-grid">
        {holiday ? (
          <StaggerItem>
            <HolidayNotice date={date} name={holiday.name} onLastSchoolDay={() => update({ date: today })} />
          </StaggerItem>
        ) : (
          <>
            <HubKpis date={date} isToday={isToday} />

            <div className="grid gap-grid xl:grid-cols-dash-9-7">
              <StaggerItem>
                <TodayByHourCard date={date} />
              </StaggerItem>
              <StaggerItem>
                <CheckInMethodsCard date={date} />
              </StaggerItem>
            </div>

            <div className="grid gap-grid md:grid-cols-2 2xl:grid-cols-dash-4-3-3">
              <StaggerItem className="md:col-span-2 2xl:col-span-1">
                <ClassHeatmapCard date={date} />
              </StaggerItem>
              {schoolWide && (
                <StaggerItem>
                  <HubInsightsCard date={date} />
                </StaggerItem>
              )}
              <StaggerItem>
                <NeedsAttentionCard date={date} />
              </StaggerItem>
            </div>
          </>
        )}

        <StaggerItem>
          <QuickActionsCard />
        </StaggerItem>
      </Stagger>

      <ClassPickerDialog open={picking} onOpenChange={setPicking} date={date} />

      {printing && classes.data && (
        <PrintTable
          title={`Attendance summary — ${formatDayLong(date)}`}
          subtitle="All classes"
          summary={
            overview.data
              ? [
                  { label: "Enrolled", value: overview.data.students.enrolled },
                  { label: "Present", value: overview.data.students.present + overview.data.students.late },
                  { label: "Late", value: overview.data.late.value },
                  { label: "Absent", value: overview.data.absent.value },
                  { label: "Attendance", value: `${overview.data.students.pct}%` },
                ]
              : undefined
          }
          headers={HEADERS}
          rows={classes.data.map(rowOf)}
        />
      )}
    </div>
  );
}
