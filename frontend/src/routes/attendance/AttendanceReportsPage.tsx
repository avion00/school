import { useEffect, useState } from "react";
import { AlarmClock, BarChart3, CalendarClock, CalendarDays, Eye, IdCard, Scale, Star, TriangleAlert, Users } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/PageHeader";
import { PrintTable } from "@/components/print/PrintTable";
import { ReportBuilder } from "@/components/reports/ReportBuilder";
import { ReportPreview } from "@/components/reports/ReportPreview";
import { ScheduledReportRow } from "@/components/reports/ScheduledReportRow";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { ListSkeleton } from "@/components/ui/ListItem";
import { ModuleActionCard } from "@/components/ui/ModuleActionCard";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { ChartSkeleton } from "@/components/ui/skeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import {
  attendanceToday,
  useDeleteScheduledReport,
  useGenerateReport,
  useReportPreview,
  useRunScheduledReport,
  useScheduledReports,
  useToggleScheduledReport,
  useUpdateScheduledReport,
} from "@/hooks/attendance/useAttendance";
import { useParseReportQuery } from "@/hooks/attendance/useAttendanceAi";
import { usePrint } from "@/hooks/usePrint";
import { useUrlState } from "@/hooks/useUrlState";
import { downloadTable } from "@/lib/exportTable";
import { cn } from "@/lib/utils";
import type { ReportConfig, ReportPreviewData, ReportSchedule, ReportType, ScheduledReport } from "@/types/attendance";
import { Link } from "react-router-dom";

const SCHEDULED_ID = "scheduled-reports";
const HIGHLIGHT_MS = 2500;
const TYPES: ReportType[] = ["daily", "monthly", "class-wise", "student-wise", "teacher", "defaulters", "late-comers"];

const POPULAR: { title: string; description: string; icon: typeof BarChart3; tone: "present" | "absent" | "excused" | "late"; patch: Partial<ReportConfig> }[] = [
  { title: "Monthly Register", description: "Complete monthly attendance register", icon: CalendarDays, tone: "present", patch: { type: "monthly" } },
  { title: "Defaulters (<75%)", description: "Students below 75% attendance", icon: TriangleAlert, tone: "absent", patch: { type: "defaulters", threshold: 75 } },
  { title: "Late Comers", description: "Students arriving late", icon: AlarmClock, tone: "excused", patch: { type: "late-comers" } },
  { title: "Teacher Attendance", description: "Staff attendance report", icon: Users, tone: "present", patch: { type: "teacher" } },
  { title: "Class Comparison", description: "Compare attendance across classes", icon: Scale, tone: "late", patch: { type: "class-wise" } },
  { title: "Student Attendance Card", description: "Individual attendance summary", icon: IdCard, tone: "present", patch: { type: "student-wise" } },
];

const SCHEDULES: { value: ReportSchedule; label: string; text: string }[] = [
  { value: "daily", label: "Every day", text: "Every day 10 AM" },
  { value: "weekly", label: "Every week", text: "Every Friday" },
  { value: "monthly", label: "Every month", text: "1st of month" },
];

const filename = (d: ReportPreviewData) => d.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
const tableOf = (d: ReportPreviewData) => ({
  headers: [d.rowHeader, d.config.type === "late-comers" ? "Late days" : "Students", "Present days", "Absent days", "Attendance %"],
  rows: d.rows.map((r) => [r.label, r.students, r.presentDays, r.absentDays, r.pct]),
});

/** Attendance › Reports (design image 7): build, preview, download or schedule. */
export function AttendanceReportsPage() {
  const today = attendanceToday();
  const [url] = useUrlState({ type: "" });
  const [config, setConfig] = useState<ReportConfig>(() => ({
    type: TYPES.includes(url.type as ReportType) ? (url.type as ReportType) : "monthly",
    from: `${today.slice(0, 7)}-01`,
    to: today,
    classId: "all",
    sectionId: "all",
    format: "pdf",
    threshold: 75,
  }));
  const [previewed, setPreviewed] = useState<ReportConfig>(config);
  const preview = useReportPreview(previewed);
  const generate = useGenerateReport();
  const parse = useParseReportQuery();
  const scheduled = useScheduledReports();
  const toggle = useToggleScheduledReport();
  const run = useRunScheduledReport();
  const remove = useDeleteScheduledReport();
  const { printing, print } = usePrint();
  const [printData, setPrintData] = useState<ReportPreviewData | null>(null);
  const [editing, setEditing] = useState<ScheduledReport | null>(null);
  const [deleting, setDeleting] = useState<ScheduledReport | null>(null);
  const [highlight, setHighlight] = useState(false);

  useEffect(() => {
    if (!highlight) return;
    const t = window.setTimeout(() => setHighlight(false), HIGHLIGHT_MS);
    return () => window.clearTimeout(t);
  }, [highlight]);

  const doGenerate = (c: ReportConfig) =>
    generate.mutate(c, {
      onSuccess: (data) => {
        if (!data) return;
        if (c.format === "pdf") {
          setPrintData(data);
          print();
          return;
        }
        downloadTable({ filename: filename(data), sheet: "Attendance", ...tableOf(data) }, c.format)
          .then(() => toast.success(`${data.title} downloaded.`, { description: `${data.rows.length} rows · ${c.format === "excel" ? "Excel" : "CSV"}` }))
          .catch(() => toast.error("Couldn't create the file."));
      },
      onError: () => toast.error("Couldn't generate the report."),
    });

  const showScheduled = () => {
    document.getElementById(SCHEDULED_ID)?.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlight(true);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        breadcrumbs={[{ label: "Attendance", to: "/attendance" }, { label: "Reports" }]}
        title="Attendance Reports"
        description="Build, download or schedule reports — they can send themselves."
        actions={
          <>
            <Button asChild variant="ghost" size="lg" shape="pill">
              <Link to="/reports/library?area=attendance">All attendance reports</Link>
            </Button>
            <Button permission="attendance.export" variant="outline-primary" size="lg" shape="pill" onClick={showScheduled}>
              <CalendarClock aria-hidden />
              Scheduled Reports{scheduled.data ? ` (${scheduled.data.length})` : ""}
            </Button>
            <Button permission="attendance.export" size="lg" shape="pill" onClick={() => doGenerate(config)} loading={generate.isPending}>
              Generate Report
            </Button>
          </>
        }
      />

      <Stagger className="space-y-grid">
        <StaggerItem>
          <ReportBuilder
            value={config}
            onChange={setConfig}
            onPreview={() => setPreviewed({ ...config })}
            onGenerate={() => doGenerate(config)}
            generating={generate.isPending}
            onDescribe={async (text) => {
              const r = await parse.mutateAsync(text);
              // Show the result once the fields have filled in.
              window.setTimeout(() => setPreviewed({ ...config, ...r.config }), 900);
              return r;
            }}
          />
        </StaggerItem>

        <div className="grid items-start gap-grid xl:grid-cols-form-aside">
          <StaggerItem className="min-w-0">
            <Card title="Report Preview" icon={Eye}>
              <AsyncContent query={preview} skeleton={<ChartSkeleton height="h-72" />} isEmpty={(d) => !d} empty={{ title: "Choose options and press Preview", icon: Eye }}>
                {(d) => d && <ReportPreview data={d} />}
              </AsyncContent>
            </Card>
          </StaggerItem>
          <StaggerItem>
            <Card id={SCHEDULED_ID} title="Saved & Scheduled Reports" icon={CalendarClock} className={cn("scroll-mt-6 transition-shadow", highlight && "ring-2 ring-primary/50")}>
              <AsyncContent query={scheduled} skeleton={<ListSkeleton rows={4} />} empty={{ title: "No scheduled reports", icon: CalendarClock }}>
                {(list) => (
                  <div>
                    {list.map((r) => (
                      <ScheduledReportRow
                        key={r.id}
                        name={r.name}
                        recipient={r.recipient}
                        scheduleLabel={r.scheduleLabel}
                        icon={r.icon}
                        enabled={r.enabled}
                        onToggle={() =>
                          toggle.mutate(r.id, {
                            onSuccess: (x) => toast.success(`${r.name} ${x?.enabled ? "will send automatically" : "paused"}.`),
                            onError: () => toast.error("Couldn't change the schedule."),
                          })
                        }
                        onEdit={() => setEditing(r)}
                        onRun={() =>
                          run.mutate(r.id, {
                            onSuccess: () => toast.success(`${r.name} sent to ${r.recipient}.`),
                            onError: () => toast.error("Couldn't run the report."),
                          })
                        }
                        onDelete={() => setDeleting(r)}
                      />
                    ))}
                  </div>
                )}
              </AsyncContent>
            </Card>
          </StaggerItem>
        </div>

        <StaggerItem>
          <Card title="Popular Reports" icon={Star}>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
              {POPULAR.map((p) => (
                <li key={p.title}>
                  <ModuleActionCard
                    icon={p.icon}
                    tone={p.tone}
                    title={p.title}
                    description={p.description}
                    onClick={() => {
                      const next = { ...config, ...p.patch };
                      setConfig(next);
                      setPreviewed(next);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                      toast.info(`${p.title} loaded in the builder.`);
                    }}
                  />
                </li>
              ))}
            </ul>
          </Card>
        </StaggerItem>
      </Stagger>

      <EditScheduleDialog report={editing} onOpenChange={(o) => !o && setEditing(null)} />
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        variant="danger"
        title={`Delete “${deleting?.name ?? ""}”?`}
        description="It stops sending. You can create it again from the builder."
        confirmLabel="Delete"
        onConfirm={() => {
          const r = deleting;
          if (r) remove.mutate(r.id, { onSuccess: () => toast.success(`${r.name} deleted.`), onError: () => toast.error("Couldn't delete the report.") });
          setDeleting(null);
        }}
      />
      {printing && printData && <PrintTable title={printData.title} subtitle={`${printData.workingDays} working days · average ${printData.avgPct}%`} {...tableOf(printData)} />}
    </div>
  );
}

function EditScheduleDialog({ report, onOpenChange }: { report: ScheduledReport | null; onOpenChange: (open: boolean) => void }) {
  const update = useUpdateScheduledReport();
  const [schedule, setSchedule] = useState<ReportSchedule>("daily");
  const [recipient, setRecipient] = useState("");
  useEffect(() => {
    if (!report) return;
    setSchedule(report.schedule);
    setRecipient(report.recipient);
  }, [report]);
  const submit = () => {
    if (!report || !recipient.trim()) return;
    const s = SCHEDULES.find((x) => x.value === schedule);
    update.mutate(
      { id: report.id, patch: { schedule, scheduleLabel: s?.text ?? report.scheduleLabel, recipient: recipient.trim() } },
      {
        onSuccess: () => {
          toast.success(`${report.name} now sends ${s?.text.toLowerCase() ?? ""}.`);
          onOpenChange(false);
        },
        onError: () => toast.error("Couldn't save the schedule."),
      },
    );
  };
  return (
    <Dialog open={Boolean(report)} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-card border-border bg-surface">
        <DialogHeader>
          <DialogTitle>Edit schedule</DialogTitle>
          <DialogDescription>{report?.name}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <FormField label="Send">
            <PremiumSelect value={schedule} onChange={(v) => setSchedule(v as ReportSchedule)} options={SCHEDULES.map((s) => ({ value: s.value, label: `${s.label} (${s.text})` }))} aria-label="Schedule" />
          </FormField>
          <FormField label="To" required error={!recipient.trim() ? "Who receives it?" : undefined}>
            <Input value={recipient} onChange={(e) => setRecipient(e.target.value)} />
          </FormField>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" shape="pill" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button permission="attendance.export" shape="pill" onClick={submit} loading={update.isPending}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
