import { useState } from "react";
import { Activity, CalendarDays, FileText, FolderOpen, IndianRupee, Trophy, Upload } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";

import { Can } from "@/components/access/Can";
import { useCan } from "@/components/access/useAccess";
import { ACTIVITY_META, formatDateDMY } from "@/components/students/meta";
import { AttendanceBars, CollectFeeDialog, FeeStatusPanel } from "@/components/students/profile/ProfilePieces";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, TableSkeleton, type DataTableColumn } from "@/components/ui/DataTable";
import { FileCard } from "@/components/ui/FileCard";
import { GaugeSkeleton } from "@/components/ui/GaugeCard";
import { KeyValueGrid } from "@/components/ui/InfoItem";
import { MonthCalendar, type DayTone } from "@/components/ui/MonthCalendar";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { ChartSkeleton, Skeleton } from "@/components/ui/skeleton";
import { StatGroup, StatGroupSkeleton } from "@/components/ui/StatGroup";
import { MethodChip } from "@/components/ui/MethodChip";
import { StatusChip } from "@/components/ui/StatusChip";
import { ActivityList, TimelineSkeleton } from "@/components/ui/Timeline";
import { useStudentActivity, useStudentAttendance, useStudentDocuments, useStudentFees, useStudentResults } from "@/hooks/students/useStudents";
import { formatMoney, formatPercent, timeAgo, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AttendanceRecord, AttendanceStatus, FeeRecord, StudentProfile, SubjectMark } from "@/types/student";

/* ── Attendance ───────────────────────────────────────────────────────── */

const DAY_STATUS: Record<AttendanceStatus, { tone: DayTone; label: string; chip: "success" | "danger" | "warning" | "info" }> = {
  present: { tone: "success", label: "Present", chip: "success" },
  late: { tone: "info", label: "Late", chip: "info" },
  leave: { tone: "warning", label: "Leave", chip: "warning" },
  absent: { tone: "danger", label: "Absent", chip: "danger" },
};

const RECORD_COLUMNS: DataTableColumn<AttendanceRecord>[] = [
  { key: "date", header: "Date", render: (r) => formatDateDMY(r.date), sortValue: (r) => r.date },
  { key: "day", header: "Day", render: (r) => formatDate(r.date, { style: "weekdayLong" }) },
  { key: "status", header: "Status", render: (r) => <StatusChip tone={DAY_STATUS[r.status].chip}>{DAY_STATUS[r.status].label}</StatusChip>, sortValue: (r) => r.status },
];

export function ProfileAttendanceTab({ student }: { student: StudentProfile }) {
  const attendance = useStudentAttendance(student.id);
  const [month, setMonth] = useState<string | null>(null);
  return (
    <AsyncContent query={attendance} skeleton={<ChartSkeleton height="h-72" />} empty={{ title: "No attendance recorded", icon: CalendarDays }} frame={(n) => <Card className="p-card">{n}</Card>}>
      {(a) => {
        const current = month ?? a.months[a.months.length - 1]?.month;
        const monthRecords = a.records.filter((r) => r.date.startsWith(current ?? ""));
        const days = Object.fromEntries(monthRecords.map((r) => [r.date, { tone: DAY_STATUS[r.status].tone, label: DAY_STATUS[r.status].label }]));
        return (
          <div className="grid gap-grid xl:grid-cols-dash-3-2">
            <Card title="Monthly attendance" icon={CalendarDays} iconStyle="tile" subtitle={`Overall ${formatPercent(a.percent)}`} className="h-full">
              <AttendanceBars attendance={a} height={200} title={`${student.name} monthly attendance`} />
            </Card>
            <Card
              title="Calendar"
              icon={CalendarDays}
              iconStyle="tile"
              className="h-full"
              actions={
                <SegmentedControl
                  options={a.months.slice(-3).map((m) => ({ value: m.month, label: m.label }))}
                  value={current ?? ""}
                  onChange={setMonth}
                  ariaLabel="Month"
                />
              }
            >
              <MonthCalendar
                month={new Date(`${current}-01`)}
                days={days}
                legend={Object.values(DAY_STATUS).map((d) => ({ tone: d.tone, label: d.label }))}
              />
            </Card>
            <Card title="Daily records" icon={FileText} iconStyle="tile" className="xl:col-span-2">
              <DataTable caption="Daily attendance records" columns={RECORD_COLUMNS} rows={a.records} rowKey={(r) => r.date} pageSize={10} density="compact" empty={{ title: "No records yet" }} />
            </Card>
          </div>
        );
      }}
    </AsyncContent>
  );
}

/* ── Results ──────────────────────────────────────────────────────────── */

const SUBJECT_COLUMNS: DataTableColumn<SubjectMark>[] = [
  { key: "subject", header: "Subject", render: (m) => <span className="font-medium">{m.subject}</span>, sortValue: (m) => m.subject },
  { key: "full", header: "Full marks", render: (m) => m.fullMarks, align: "right" },
  { key: "marks", header: "Obtained", render: (m) => <span className="tabular">{m.marks}</span>, sortValue: (m) => m.marks, align: "right" },
  {
    key: "grade",
    header: "Grade",
    render: (m) => <StatusChip tone={m.grade === "NG" ? "danger" : "success"} appearance="outline">{m.grade}</StatusChip>,
  },
];

export function ProfileResultsTab({ student }: { student: StudentProfile }) {
  const results = useStudentResults(student.id);
  const [termId, setTermId] = useState<string | null>(null);
  return (
    <Card title="Results" icon={Trophy} iconStyle="tile">
      <AsyncContent query={results} skeleton={<div className="space-y-6"><StatGroupSkeleton /><TableSkeleton rows={5} columns={4} /></div>} isEmpty={(r) => !r || r.terms.length === 0} empty={{ title: "No results published yet", icon: Trophy }}>
        {(r) => {
          const term = r.terms.find((t) => t.examId === termId) ?? r.terms[r.terms.length - 1];
          return (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <SegmentedControl options={r.terms.map((t) => ({ value: t.examId, label: t.term }))} value={term.examId} onChange={setTermId} size="md" ariaLabel="Term" />
                <Link to="/exams/report-cards" className={buttonVariants({ variant: "outline-primary", shape: "pill" })}>
                  <FileText aria-hidden />
                  View Report Card
                </Link>
              </div>
              <StatGroup
                items={[
                  { label: "Percentage", value: term.percentage, format: (n) => formatPercent(n) },
                  { label: "GPA", value: term.gpa, format: (n) => n.toFixed(1) },
                  { label: "Rank in class", value: term.rank ?? "—" },
                  { label: "Result", value: term.result === "pass" ? "Pass" : "Fail" },
                ]}
              />
              <DataTable empty={{ title: "No marks for this term", description: "Marks appear once results are published." }} caption={`${term.term} marks`} columns={SUBJECT_COLUMNS} rows={term.subjects} rowKey={(m) => m.subject} />
            </div>
          );
        }}
      </AsyncContent>
    </Card>
  );
}

/* ── Fees ─────────────────────────────────────────────────────────────── */

const LEDGER_COLUMNS: DataTableColumn<FeeRecord>[] = [
  { key: "date", header: "Date", render: (r) => formatDateDMY(r.date), sortValue: (r) => r.date },
  { key: "desc", header: "Description", render: (r) => <span className="line-clamp-2 min-w-[10rem] max-w-[15rem] whitespace-normal">{r.description}</span> },
  { key: "receipt", header: "Receipt", render: (r) => r.receiptNo ?? "—", hideOnMobile: true },
  { key: "method", header: "Method", render: (r) => (r.method ? <MethodChip method={r.method} /> : "—") },
  {
    key: "amount",
    header: "Amount",
    align: "right",
    render: (r) => <span className={cn("font-semibold tabular", r.type === "payment" ? "text-success" : "text-fg")}>{r.type === "payment" ? "− " : ""}{formatMoney(r.amount)}</span>,
    sortValue: (r) => r.amount,
  },
];

export function ProfileFeesTab({ student }: { student: StudentProfile }) {
  const fees = useStudentFees(student.id);
  const canCollect = useCan("fees.create");
  const [paying, setPaying] = useState(false);
  return (
    <AsyncContent query={fees} skeleton={<div className="grid gap-grid xl:grid-cols-dash-3-2"><GaugeSkeleton /><TableSkeleton /></div>} empty={{ title: "No fees billed", icon: IndianRupee }} frame={(n) => <Card className="p-card">{n}</Card>}>
      {(f) => f.statusOnly ? (
        <Card title="Fee Status" icon={IndianRupee} iconStyle="tile">
          <FeeStatusPanel fees={f} onPay={() => undefined} />
        </Card>
      ) : (
        <div className="grid gap-grid xl:grid-cols-dash-1-2">
          <Card title="Fee Status" icon={IndianRupee} iconStyle="tile" className="h-full">
            <FeeStatusPanel fees={f} onPay={() => setPaying(true)} />
            <KeyValueGrid
              className="mt-6 border-t border-border pt-4"
              columns={2}
              items={[
                { label: "Billed", value: formatMoney(f.billed) },
                { label: "Paid", value: formatMoney(f.paid) },
                { label: "Due", value: formatMoney(f.due) },
                { label: "Next due", value: f.nextDueDate ? formatDateDMY(f.nextDueDate) : "—" },
              ]}
            />
          </Card>
          <Card title="Ledger" icon={FileText} iconStyle="tile" actions={f.due > 0 && canCollect ? <Button shape="pill" size="sm" onClick={() => setPaying(true)}>Pay Now</Button> : undefined}>
            <DataTable caption="Fee ledger" columns={LEDGER_COLUMNS} rows={f.ledger} rowKey={(r) => r.id} empty={{ title: "No ledger entries" }} />
          </Card>
          <CollectFeeDialog open={paying} onOpenChange={setPaying} studentId={student.id} studentName={student.name} due={f.due} />
        </div>
      )}
    </AsyncContent>
  );
}

/* ── Documents ────────────────────────────────────────────────────────── */

export function ProfileDocumentsTab({ student }: { student: StudentProfile }) {
  const navigate = useNavigate();
  const docs = useStudentDocuments(student.id);
  return (
    <Card
      title="Documents"
      icon={FolderOpen}
      iconStyle="tile"
      actions={
        <Can permission="students.edit">
          <Button variant="outline-primary" shape="pill" size="sm" onClick={() => navigate(`/students/${student.id}/edit?tab=documents`)}>
            <Upload aria-hidden />
            Upload
          </Button>
        </Can>
      }
    >
      <AsyncContent
        query={docs}
        skeleton={<div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-44 rounded-card" />)}</div>}
        empty={{ title: "No documents uploaded", description: "Upload a birth certificate or transfer certificate from the edit page.", icon: FolderOpen }}
      >
        {(list) => (
          <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
            {list.map((d) => (
              <FileCard key={d.id} title={d.kind} fileName={d.fileName} size={d.size} date={formatDateDMY(d.uploadedAt)} verified={d.verified} url={d.url} />
            ))}
          </div>
        )}
      </AsyncContent>
    </Card>
  );
}

/* ── Activity ─────────────────────────────────────────────────────────── */

export function ProfileActivityTab({ student }: { student: StudentProfile }) {
  const activity = useStudentActivity(student.id);
  return (
    <Card title="Activity" icon={Activity} iconStyle="tile">
      <AsyncContent query={activity} skeleton={<TimelineSkeleton rows={6} />} empty={{ title: "No activity yet", icon: Activity }}>
        {(items) => (
          <ActivityList
            className="max-w-2xl"
            items={items.map((a) => ({
              id: a.id,
              message: (
                <>
                  {a.title}
                  {a.detail && <span className="block text-xs font-normal text-fg-muted">{a.detail}</span>}
                </>
              ),
              time: `${timeAgo(a.at)} · ${formatDateDMY(a.at)}`,
              icon: ACTIVITY_META[a.kind].icon,
              tone: ACTIVITY_META[a.kind].tone,
            }))}
          />
        )}
      </AsyncContent>
    </Card>
  );
}
