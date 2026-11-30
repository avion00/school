import { BookOpen, CalendarClock, CalendarRange, Repeat2, Clock, ExternalLink, Layers, Plus, Rows3, Trash2 } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";

import { DraftBar } from "@/components/settings/module/DraftBar";
import { RolloverWizard } from "@/components/settings/module/RolloverWizard";
import { SectionHeading } from "@/components/settings/module/SectionHeading";
import { SettingRow, SettingsCard } from "@/components/settings/module/SettingRow";
import { TermTable } from "@/components/settings/module/TermTable";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconButton } from "@/components/ui/icon-button";
import { InfoItem } from "@/components/ui/InfoItem";
import { Input } from "@/components/ui/input";
import { ModuleActionCard } from "@/components/ui/ModuleActionCard";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { TimeSelect } from "@/components/ui/TimeSelect";
import { useAttendanceRules } from "@/hooks/attendance/useAttendance";
import { useSettingsDraft } from "@/hooks/settings/useSettings";
import { useFormat } from "@/hooks/useFormat";
import { weekdayNames } from "@/lib/format";
import { currentYear, followingYear } from "@/lib/settings/academicYear";
import { ALL_SUBJECTS } from "@/lib/teachers";
import { getStudentDirectory } from "@/services/student/directory";
import type { WeekdayKey } from "@/types/attendance";
import type { AcademicYearSetting, SchoolShift } from "@/types/settings";

const KEYS = ["academic.years", "academic.shifts"] as const;

const STATUS = {
  current: { label: "Current", tone: "success" as const },
  next: { label: "Next", tone: "info" as const },
  archived: { label: "Archived", tone: "neutral" as const },
};

const WEEK_KEYS: WeekdayKey[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

/** Working days and hours belong to Attendance Rules; shown here, changed there. */
function SchoolDayCard() {
  const rules = useAttendanceRules().data;
  const format = useFormat();
  return (
    <Card
      title="Working days and school hours"
      icon={Clock}
      subtitle="Owned by Attendance Rules"
      wrapHeader
      actions={
        <Button asChild variant="outline-primary" size="sm" shape="pill">
          <Link to="/attendance/rules">
            Change in Attendance Rules
            <ExternalLink aria-hidden />
          </Link>
        </Button>
      }
    >
      {!rules ? (
        <Skeleton className="h-16 w-full rounded-tile" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-3">
          <InfoItem icon={CalendarRange} label="Working days" wrap value={WEEK_KEYS.flatMap((day, i) => (rules.workingDays.includes(day) ? [weekdayNames(format.config.language, true)[i]] : [])).join(", ")} />
          <InfoItem icon={Clock} label="School hours" value={format.timeRange(rules.hours.schoolStart, rules.hours.schoolEnds, { pad: false })} />
          <InfoItem icon={CalendarClock} label="Late after" value={format.time(rules.hours.lateAfter)} />
        </div>
      )}
    </Card>
  );
}

/** School › Academic Year & Structure. */
export function AcademicSection() {
  const [params, setParams] = useSearchParams();
  const draft = useSettingsDraft("academic", KEYS);
  const format = useFormat();
  const years = draft.values["academic.years"];
  const shifts = draft.values["academic.shifts"];
  const current = currentYear(years);
  const students = getStudentDirectory(current?.start ?? "2025-04-01");
  const wizard = params.get("rollover") === "1";
  const openWizard = (open: boolean) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        if (open) next.set("rollover", "1");
        else next.delete("rollover");
        return next;
      },
      { replace: true },
    );

  const setYear = (year: AcademicYearSetting) => draft.set("academic.years", years.map((y) => (y.id === year.id ? year : y)));
  const setShift = (i: number, patch: Partial<SchoolShift>) => draft.set("academic.shifts", shifts.map((s, j) => (i === j ? { ...s, ...patch } : s)));
  const sorted = [...years].sort((a, b) => b.start.localeCompare(a.start));

  if (wizard) {
    return (
      <>
        <SectionHeading section="academic" />
        <RolloverWizard onClose={() => openWizard(false)} />
      </>
    );
  }

  return (
    <>
      <SectionHeading
        section="academic"
        actions={
          <span data-setting="academic.rollover" className="setting-row relative inline-flex">
            <Button shape="pill" onClick={() => openWizard(true)} disabled={draft.dirty} title={draft.dirty ? "Save or discard your changes first." : undefined}>
              <Repeat2 aria-hidden />
              New year rollover
            </Button>
          </span>
        }
      />
      <SettingsCard
        title="Academic years and terms"
        icon={CalendarRange}
        actions={
          !years.some((y) => y.status === "next") && current ? (
            <Button variant="outline-primary" size="sm" shape="pill" onClick={() => draft.set("academic.years", [followingYear(current), ...years])}>
              <Plus aria-hidden />
              Add next year
            </Button>
          ) : undefined
        }
      >
        <SettingRow settingKey="academic.years" stacked group edited={"academic.years" in draft.patch} error={draft.issueFor("academic.years")?.message}>
          <div className="space-y-4">
            {sorted.map((year) => (
              <section key={year.id} aria-label={`Academic year ${year.name}`} className="rounded-tile border border-border p-4">
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <h3 className="text-title font-semibold text-fg">{year.name}</h3>
                  <StatusChip tone={STATUS[year.status].tone}>{STATUS[year.status].label}</StatusChip>
                  {year.status === "next" && (
                    <Button variant="ghost" size="xs" shape="pill" className="ml-auto" onClick={() => draft.set("academic.years", years.filter((y) => y.id !== year.id))}>
                      <Trash2 aria-hidden />
                      Remove
                    </Button>
                  )}
                </div>
                {year.status === "archived" ? (
                  <p className="text-sm text-fg-muted">
                    {format.date(year.start, { calendar: "ad" })} – {format.date(year.end, { calendar: "ad" })} · {format.date(year.start, { calendar: "bs" })} – {format.date(year.end, { calendar: "bs" })} · {year.terms.length} terms
                  </p>
                ) : (
                  <TermTable year={year} onChange={setYear} />
                )}
              </section>
            ))}
          </div>
        </SettingRow>
      </SettingsCard>

      <SettingsCard title="Shifts" icon={Rows3}>
        <SettingRow settingKey="academic.shifts" stacked group edited={"academic.shifts" in draft.patch} error={draft.issueFor("academic.shifts")?.message}>
          <ul className="space-y-2">
            {shifts.map((shift, i) => (
              <li key={shift.id} className="grid items-center gap-2 sm:grid-cols-[minmax(0,1fr)_8.5rem_8.5rem_minmax(0,1fr)_auto]">
                <Input aria-label={`Shift ${i + 1} name`} value={shift.name} onChange={(e) => setShift(i, { name: e.target.value })} />
                <TimeSelect aria-label={`${shift.name} starts`} value={shift.from} onChange={(from) => setShift(i, { from })} from="05:00" to="20:00" step={15} />
                <TimeSelect aria-label={`${shift.name} ends`} value={shift.to} onChange={(to) => setShift(i, { to })} from="05:00" to="20:00" step={15} />
                <Input aria-label={`${shift.name} classes`} value={shift.classes} onChange={(e) => setShift(i, { classes: e.target.value })} placeholder="Classes" />
                <IconButton icon={Trash2} label={`Remove ${shift.name}`} size="sm" onClick={() => draft.set("academic.shifts", shifts.filter((_, j) => j !== i))} />
              </li>
            ))}
          </ul>
          <Button variant="outline" size="xs" shape="pill" className="mt-2" disabled={shifts.length >= 4} onClick={() => draft.set("academic.shifts", [...shifts, { id: `shift-${shifts.length + 1}-${Date.now().toString(36)}`, name: "New shift", from: "10:00", to: "16:00", classes: "" }])}>
            <Plus aria-hidden />
            Add shift
          </Button>
        </SettingRow>
      </SettingsCard>

      <SchoolDayCard />

      <div className="grid gap-grid sm:grid-cols-3">
        <ModuleActionCard to="/classes" icon={Layers} title={`${format.number(new Set(students.map((s) => s.classId)).size)} classes`} description="Manage in Classes" />
        <ModuleActionCard to="/classes" icon={Rows3} title={`${format.number(new Set(students.map((s) => s.sectionId)).size)} sections`} description="Manage in Classes" />
        <ModuleActionCard to="/subjects" icon={BookOpen} title={`${format.number(ALL_SUBJECTS.length)} subjects`} description="Manage in Subjects" />
      </div>

      <DraftBar draft={draft} permission="settings.academic.edit" confirmTitle="Save the academic calendar?" successMessage="Academic year saved." />
    </>
  );
}
