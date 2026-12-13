import { useState } from "react";
import { ArrowRight, CalendarDays, Clock, FileText, IndianRupee, Trophy, Users } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";

import { usePermissions } from "@/components/access/useAccess";
import { LollipopChart } from "@/components/charts/ColumnChart";
import { AttendanceBars, CollectFeeDialog, FeeStatusPanel } from "@/components/students/profile/ProfilePieces";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Card } from "@/components/ui/card";
import { HomeworkSummaryCard } from "@/components/students/profile/HomeworkSummaryCard";
import { ContactRow } from "@/components/ui/ContactRow";
import { DataTable, TableSkeleton, type DataTableColumn } from "@/components/ui/DataTable";
import { Divider } from "@/components/ui/Divider";
import { GaugeSkeleton } from "@/components/ui/GaugeCard";
import { ChartSkeleton } from "@/components/ui/skeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip, TrendChip } from "@/components/ui/StatusChip";
import { Timeline, TimelineSkeleton } from "@/components/ui/Timeline";
import { useStudentActivity, useStudentAttendance, useStudentFees, useStudentResults } from "@/hooks/students/useStudents";
import { formatPercent, formatTime, timeAgo } from "@/lib/format";
import type { StudentProfile, SubjectMark } from "@/types/student";

/** 1 → "1st", 5 → "5th", 22 → "22nd". */
function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

const MARK_COLUMNS: DataTableColumn<SubjectMark>[] = [
  { key: "subject", header: "Subject", render: (m) => <span className="font-medium">{m.subject}</span> },
  { key: "marks", header: "Marks", render: (m) => <span className="tabular">{m.marks}</span> },
  { key: "grade", header: "Grade", render: (m) => <StatusChip tone="success" appearance="outline">{m.grade}</StatusChip> },
];

const RELATION_LABEL: Record<string, string> = { father: "Father", mother: "Mother", guardian: "Guardian", other: "Guardian" };

/** Profile › Overview (design image 5). */
export function ProfileOverviewTab({ student }: { student: StudentProfile }) {
  const navigate = useNavigate();
  const [paying, setPaying] = useState(false);
  const attendance = useStudentAttendance(student.id);
  const results = useStudentResults(student.id);
  const fees = useStudentFees(student.id);
  const showFees = usePermissions().access.fields.fees !== "hidden";
  const activity = useStudentActivity(student.id);
  const tab = (t: string) => ({ label: `Open ${t}`, to: `/students/${student.id}?tab=${t}` });

  return (
    <Stagger className="space-y-grid">
      <div className="grid gap-grid md:grid-cols-2 xl:grid-cols-3">
        <StaggerItem>
          <Card title="Attendance" icon={CalendarDays} iconStyle="tile" arrow={tab("attendance")} className="h-full">
            <AsyncContent query={attendance} compact skeleton={<ChartSkeleton bars={6} height="h-40" />} empty={{ title: "No attendance yet", icon: CalendarDays }}>
              {(a) => (
                <div className="space-y-3">
                  <p className="text-kpi font-semibold text-fg">{formatPercent(a.percent)}</p>
                  <AttendanceBars attendance={a} title={`${student.name} monthly attendance`} />
                </div>
              )}
            </AsyncContent>
          </Card>
        </StaggerItem>

        <StaggerItem>
          <Card title="Academic Performance" icon={Trophy} iconStyle="tile" arrow={tab("results")} className="h-full">
            <AsyncContent query={results} compact skeleton={<ChartSkeleton bars={3} height="h-40" />} isEmpty={(r) => !r || r.terms.length === 0} empty={{ title: "No results published", icon: Trophy }}>
              {(r) => (
                <div className="flex gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-3">
                      <p className="text-kpi font-semibold text-fg">{r.latest === null ? "—" : formatPercent(r.latest)}</p>
                      {r.change !== null && <TrendChip value={`${r.change >= 0 ? "+" : ""}${r.change}%`} direction={r.change >= 0 ? "up" : "down"} icon="trend" />}
                    </div>
                    <LollipopChart
                      className="mt-2"
                      title="Percentage by term"
                      data={r.terms.map((t) => ({ label: t.term, value: t.percentage }))}
                      max={100}
                      valueLabels
                      activeStyle="dot"
                      defaultActive={r.terms.length - 1}
                      formatValue={(v) => v.toFixed(1) + "%"}
                      height={110}
                    />
                  </div>
                  {r.rank !== null && (
                    <>
                      <Divider orientation="vertical" />
                      <div className="flex w-20 shrink-0 flex-col justify-center">
                        <p className="text-sm text-fg-muted">Rank</p>
                        <p className="text-kpi font-semibold text-fg">{ordinal(r.rank)}</p>
                        <p className="text-sm text-fg-muted">in class</p>
                      </div>
                    </>
                  )}
                </div>
              )}
            </AsyncContent>
          </Card>
        </StaggerItem>

        {showFees && (
          <StaggerItem className="md:col-span-2 xl:col-span-1">
            <Card title="Fee Status" icon={IndianRupee} iconStyle="tile" arrow={tab("fees")} className="h-full">
              <AsyncContent query={fees} compact skeleton={<GaugeSkeleton />} empty={{ title: "No fees billed", icon: IndianRupee }}>
                {(f) => <FeeStatusPanel fees={f} onPay={() => setPaying(true)} />}
              </AsyncContent>
            </Card>
          </StaggerItem>
        )}
      </div>

      <div className="grid gap-grid md:grid-cols-2 xl:grid-cols-3">
        <StaggerItem>
          <Card title="Parents / Guardian" icon={Users} iconStyle="tile" arrow={{ label: "Edit guardians", to: `/students/${student.id}/edit?tab=parents` }} className="h-full">
            {student.guardians.length === 0 ? (
              <p className="py-6 text-center text-sm text-fg-muted">No guardians on record.</p>
            ) : (
              student.guardians.map((g) => (
                <ContactRow
                  key={`${g.relation}-${g.name}`}
                  name={g.name}
                  relation={RELATION_LABEL[g.relation]}
                  detail={[g.occupation, g.phone].filter(Boolean).join(" · ")}
                  phone={g.phone}
                  onMessage={() => navigate("/messages/new")}
                />
              ))
            )}
          </Card>
        </StaggerItem>

        <StaggerItem>
          <Card title="Recent Results" icon={FileText} iconStyle="tile" arrow={tab("results")} className="h-full">
            <AsyncContent query={results} compact skeleton={<TableSkeleton rows={3} columns={3} />} isEmpty={(r) => !r || r.terms.length === 0} empty={{ title: "No results yet", icon: FileText }}>
              {(r) => (
                <div className="space-y-3">
                  <DataTable empty={{ title: "No marks yet", description: "Marks appear once results are published." }} caption="Latest term marks" columns={MARK_COLUMNS} rows={r.terms[r.terms.length - 1].subjects.slice(0, 3)} rowKey={(m) => m.subject} density="compact" minWidth="min-w-[16rem]" />
                  <Link to="/exams/report-cards" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
                    View Report Card <ArrowRight className="h-4 w-4" aria-hidden />
                  </Link>
                </div>
              )}
            </AsyncContent>
          </Card>
        </StaggerItem>

        <StaggerItem className="md:col-span-2 xl:col-span-1">
          <Card title="Recent Activity" icon={Clock} iconStyle="tile" arrow={tab("activity")} className="h-full">
            <AsyncContent query={activity} compact skeleton={<TimelineSkeleton rows={4} />} empty={{ title: "No activity yet", icon: Clock }}>
              {(items) => (
                <Timeline
                  items={items.slice(0, 4).map((a) => ({
                    id: a.id,
                    title: `${a.title} — ${Date.now() - new Date(a.at).getTime() < 86_400_000 ? `today ${formatTime(a.at, { pad: false })}` : timeAgo(a.at)}`,
                    description: a.detail,
                  }))}
                />
              )}
            </AsyncContent>
          </Card>
        </StaggerItem>
      </div>
      <StaggerItem>
        <HomeworkSummaryCard studentId={student.id} />
      </StaggerItem>
      {fees.data && <CollectFeeDialog open={paying} onOpenChange={setPaying} studentId={student.id} studentName={student.name} due={fees.data.due} />}
    </Stagger>
  );
}

