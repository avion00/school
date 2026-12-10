import { useState } from "react";
import { Pencil, Wand2 } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import { ExportMenu, type ExportFormat } from "@/components/attendance/ExportMenu";
import { PageHeader } from "@/components/layout/PageHeader";
import { RegenerateNotice } from "@/components/timetable/RegenerateNotice";
import { PrintTable } from "@/components/print/PrintTable";
import { DAY_LONG, slotShort } from "@/components/timetable/meta";
import {
  FreeNowCard,
  HappeningNowCard,
  HubKpis,
  QuickActionsCard,
  SubjectLoadCard,
  TimetableSuggestionsCard,
  TodayBellCard,
} from "@/components/timetable/hub/HubWidgets";
import { Button } from "@/components/ui/button";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { useTimetableOverview } from "@/hooks/timetable/useTimetable";
import { usePrint } from "@/hooks/usePrint";
import { useSchoolNow } from "@/hooks/useSchoolNow";
import { formatTime } from "@/lib/attendance";
import { isoDay } from "@/lib/dates";
import { downloadTable } from "@/lib/exportTable";
import { SCHOOL_DAYS } from "@/lib/timetable/week";
import { timetableService } from "@/services/timetableService";
import { activeYears, termTitle } from "@/lib/settings/academicYear";

const HEADERS = ["Class", "Day", "Period", "Time", "Subject", "Teacher", "Room"];

/** Every published lesson as table rows (export / print). */
async function allLessonRows(): Promise<(string | number)[][]> {
  const days = await Promise.all(SCHOOL_DAYS.map((day) => timetableService.getMasterTimetable({ by: "class", day })));
  return days.flatMap((m) =>
    !m
      ? []
      : m.rows.flatMap((row) =>
          m.slots.flatMap((slot) => {
            const l = row.cells[slot.id];
            return l ? [[row.label, DAY_LONG[m.day], slotShort(slot, m.slots), `${formatTime(slot.start)} – ${formatTime(slot.end)}`, l.subject.name, l.teacher?.name ?? "", l.room?.name ?? ""]] : [];
          }),
        ),
  );
}

/** Timetable › Overview (design image 1). */
export function TimetableHubPage() {
  const now = useSchoolNow(30_000);
  const date = isoDay(now);
  const overview = useTimetableOverview(date);
  const term = overview.data?.term ?? termTitle(activeYears(), date);
  const { printing, print } = usePrint();
  const [printRows, setPrintRows] = useState<(string | number)[][] | null>(null);

  const exportAll = async (format: ExportFormat) => {
    try {
      const rows = await allLessonRows();
      if (!rows.length) return toast.info("There is no published timetable to export yet.");
      if (format === "pdf") {
        setPrintRows(rows);
        print();
        return;
      }
      await downloadTable({ filename: `timetable-v${overview.data?.published?.number ?? ""}`, sheet: "Timetable", headers: HEADERS, rows }, format);
      toast.success("Timetable exported.");
    } catch {
      toast.error("Couldn't create the file.");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        breadcrumbs={[{ label: "Timetable", to: "/timetable" }, { label: "Overview" }]}
        title="Timetable"
        description="One timetable for the whole school — teachers, attendance and the dashboard read it live."
        actions={
          <>
            <PremiumSelect aria-label="Term" size="pill" className="w-48" value={term} onChange={() => toast.info("Only the current term has a timetable in this demo.")} options={[{ value: term, label: term }]} />
            <ExportMenu permission="timetable.export" onExport={(f) => void exportAll(f)} disabled={!overview.data?.published} />
            <Button size="lg" shape="pill" variant="ai" permission="timetable.create" asChild>
              <Link to="/timetable/generate">
                <Wand2 aria-hidden />
                Generate
              </Link>
            </Button>
            <Button size="lg" shape="pill" asChild>
              <Link to="/timetable/class?mode=edit">
                <Pencil aria-hidden />
                Edit Timetable
              </Link>
            </Button>
          </>
        }
      />

      <RegenerateNotice />

      <Stagger className="space-y-grid">
        <HubKpis date={date} />

        <div className="grid gap-grid xl:grid-cols-dash-9-7">
          <StaggerItem>
            <HappeningNowCard />
          </StaggerItem>
          <StaggerItem className="xl:row-span-2">
            <TodayBellCard date={date} />
          </StaggerItem>
          <StaggerItem>
            <div className="grid h-full gap-grid md:grid-cols-2">
              <SubjectLoadCard date={date} />
              <FreeNowCard date={date} />
            </div>
          </StaggerItem>
        </div>

        <StaggerItem>
          <TimetableSuggestionsCard date={date} className="h-auto" />
        </StaggerItem>

        <StaggerItem>
          <QuickActionsCard />
        </StaggerItem>
      </Stagger>

      {printing && printRows && <PrintTable title={`Timetable v${overview.data?.published?.number ?? ""}`} subtitle={term} headers={HEADERS} rows={printRows} />}
    </div>
  );
}
