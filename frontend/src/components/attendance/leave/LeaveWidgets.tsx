import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarDays, CalendarRange, ChevronLeft, ChevronRight, Clock, FileText, Image as ImageIcon, Paperclip, PieChart, Smartphone, Sparkles, TriangleAlert, Users } from "lucide-react";
import { toast } from "sonner";

import { formatMonth, STUDENT_LEAVE_STATUS, STUDENT_LEAVE_TYPE } from "@/components/attendance/meta";
import { DonutChart } from "@/components/charts/DonutChart";
import { seriesColor } from "@/components/charts/series";
import { LeaveRequestRow } from "@/components/leave/LeaveRequestRow";
import { LiveBadge } from "@/components/live/Live";
import { formatLeaveRange } from "@/components/teachers/meta";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { AvatarGroup } from "@/components/ui/avatar-group";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ClassChip } from "@/components/ui/ClassChip";
import { DateInput } from "@/components/ui/DateInput";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Drawer } from "@/components/ui/drawer";
import { SearchField } from "@/components/ui/FilterBar";
import { FileDropzone } from "@/components/ui/FileDropzone";
import { FormField } from "@/components/ui/form-field";
import { IconButton } from "@/components/ui/icon-button";
import { IconTile } from "@/components/ui/IconTile";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { ListSkeleton } from "@/components/ui/ListItem";
import { MonthCalendar, type DayTone } from "@/components/ui/MonthCalendar";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { ChartSkeleton, Skeleton } from "@/components/ui/skeleton";
import { StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { Textarea } from "@/components/ui/textarea";
import {
  attendanceToday,
  useAddStudentLeave,
  useApproveStudentLeave,
  useLeaveByType,
  useLeaveStats,
  useRejectStudentLeave,
  useStudentLeaveCalendar,
  useStudentSearch,
} from "@/hooks/attendance/useAttendance";
import { useLeaveCheck } from "@/hooks/attendance/useAttendanceAi";
import { isoDay, parseIsoDay } from "@/lib/dates";
import { collapseOut } from "@/lib/motion";
import { samplePdfBlob } from "@/lib/samplePdf";
import { cn } from "@/lib/utils";
import type { StudentLeaveRequest, StudentLeaveStatus, StudentLeaveType } from "@/types/attendance";

const KPI_GRID = "grid gap-grid sm:grid-cols-2 xl:grid-cols-4";

/* ── KPIs ─────────────────────────────────────────────────────────────── */

export function LeaveKpis() {
  const q = useLeaveStats();
  return (
    <AsyncContent
      query={q}
      skeleton={<div className={KPI_GRID}>{Array.from({ length: 4 }, (_, i) => <KpiCardSkeleton key={i} />)}</div>}
      isEmpty={(s) => !s}
      frame={(n) => <Card className="p-card">{n}</Card>}
      empty={{ title: "No leave requests yet", icon: CalendarRange }}
    >
      {(s) =>
        s && (
          <div className={KPI_GRID}>
            <StaggerItem>
              <KpiCard
                highlighted
                label="Pending"
                headerAside={<LiveBadge />}
                value={s.pending.value}
                sparkline={s.pending.trend}
                footer={<StatusChip tone="neutral" className="bg-primary-foreground/15 text-primary-foreground">Needs review</StatusChip>}
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                label="Approved This Week"
                icon={CalendarDays}
                value={s.approvedThisWeek.value}
                sparkline={s.approvedThisWeek.trend}
                sparklineArea
                sparklineTone="present"
                trend={{ value: `${s.approvedThisWeek.delta}%`, direction: "up", suffix: "vs last week" }}
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                label="Students on Leave Today"
                icon={Users}
                value={s.onLeaveToday.value}
                aside={s.onLeaveToday.people.length ? <AvatarGroup items={s.onLeaveToday.people.map((p) => ({ id: p.id, name: p.name, imageUrl: p.photoUrl ?? undefined }))} size="lg" maxVisible={4} /> : undefined}
                trend={{ value: s.onLeaveToday.delta, direction: "up", suffix: "vs yesterday" }}
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                label="Avg. Response Time"
                icon={Clock}
                value={`${s.avgResponseHrs.value} hrs`}
                aside={<IconTile icon={Clock} tone="present" size="lg" round />}
                trend={{ value: `${Math.abs(s.avgResponseHrs.delta)} hrs`, direction: s.avgResponseHrs.delta >= 0 ? "up" : "down", suffix: "vs last week", positive: "down" }}
              />
            </StaggerItem>
          </div>
        )
      }
    </AsyncContent>
  );
}

/* ── Request card ─────────────────────────────────────────────────────── */

/** A student leave request with the AI auto-check, attachment and the decision. */
export function StudentLeaveCard({
  leave,
  onApprove,
  onReject,
  onPreview,
  approving,
}: {
  leave: StudentLeaveRequest;
  onApprove: () => void;
  onReject: () => void;
  onPreview: () => void;
  approving?: boolean;
}) {
  const pending = leave.status === "pending";
  const check = useLeaveCheck(pending ? leave : null);
  const flagged = check.data && !check.data.ok;
  const type = STUDENT_LEAVE_TYPE[leave.type];
  return (
    <article className={cn("rounded-card border bg-surface shadow-card", flagged ? "border-attendance-late/60 bg-attendance-late-soft/30" : "border-border/60")}>
      <LeaveRequestRow
        layout="columns"
        name={leave.student.name}
        photoUrl={leave.student.photoUrl}
        chips={
          <>
            <ClassChip label={leave.classLabel} />
            <StatusChip tone={type.tone}>{type.label}</StatusChip>
          </>
        }
        subline={
          <>
            <p className="flex items-center gap-1.5">
              <Smartphone className="h-3.5 w-3.5" aria-hidden />
              {leave.submittedBy} · {leave.channel === "parent-app" ? "via Parent App" : leave.channel === "student-app" ? "via Student App" : "added by the office"}
            </p>
            <p className="flex items-center gap-1.5">
              <CalendarDays className="h-3.5 w-3.5" aria-hidden />
              {formatLeaveRange(leave.from, leave.to, leave.days)}
            </p>
          </>
        }
        reason={leave.reason}
        attachment={
          leave.attachment && (
            <button
              type="button"
              onClick={onPreview}
              className="inline-flex max-w-full items-center gap-1.5 rounded-pill bg-surface-muted px-3 py-1 text-xs font-medium text-fg hover:bg-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
              aria-label={`Preview ${leave.attachment.name}`}
            >
              <Paperclip className="h-3.5 w-3.5 text-fg-muted" aria-hidden />
              <span className="truncate">{leave.attachment.name}</span>
            </button>
          )
        }
        actions={
          pending ? (
            <>
              <Button permission="attendance.approve" size="sm" shape="pill" className="min-w-24" loading={approving} onClick={onApprove}>
                Approve
              </Button>
              <Button permission="attendance.approve" variant="outline" size="sm" shape="pill" className="min-w-24" onClick={onReject}>
                Reject
              </Button>
            </>
          ) : (
            <StatusChip tone={STUDENT_LEAVE_STATUS[leave.status].tone} dot>
              {STUDENT_LEAVE_STATUS[leave.status].label}
            </StatusChip>
          )
        }
        note={
          pending ? (
            check.isPending ? (
              <Skeleton className="h-7 w-2/3 rounded-pill" />
            ) : check.data ? (
              <p aria-live="polite" className={cn("flex items-center gap-2 rounded-pill px-3 py-1.5 text-xs font-medium", check.data.ok ? "bg-ai-light text-ai" : "bg-attendance-late-soft text-attendance-late")}>
                {check.data.ok ? <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden /> : <TriangleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden />}
                {check.data.text}
              </p>
            ) : null
          ) : leave.status === "rejected" && leave.rejectReason ? (
            <p className="text-xs text-fg-muted">Reason: {leave.rejectReason}</p>
          ) : null
        }
      />
    </article>
  );
}

/** The request list for a status tab; decided requests collapse out of "Pending". */
export function LeaveList({ status, rows, loading, onReject, onPreview }: { status: StudentLeaveStatus | "all"; rows: StudentLeaveRequest[]; loading: boolean; onReject: (l: StudentLeaveRequest) => void; onPreview: (l: StudentLeaveRequest) => void }) {
  const approve = useApproveStudentLeave();
  if (loading) return <ListSkeleton rows={4} />;
  const shown = rows.filter((l) => status === "all" || l.status === status);
  return (
    <ul className="space-y-3" aria-label="Leave requests">
      <AnimatePresence initial={false}>
        {shown.map((l) => (
          <motion.li key={l.id} layout variants={collapseOut} initial={false} animate="show" exit="exit">
            <StudentLeaveCard
              leave={l}
              approving={approve.isPending && approve.variables === l.id}
              onApprove={() =>
                approve.mutate(l.id, {
                  onSuccess: () => toast.success(`Leave approved for ${l.student.name}.`, { description: `Marked Excused for ${formatLeaveRange(l.from, l.to, l.days)}.` }),
                  onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't approve the leave."),
                })
              }
              onReject={() => onReject(l)}
              onPreview={() => onPreview(l)}
            />
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}

/* ── Calendar & types ─────────────────────────────────────────────────── */

export function LeaveCalendarCard({ onViewAll }: { onViewAll: () => void }) {
  const today = attendanceToday();
  const [month, setMonth] = useState(today.slice(0, 7));
  const cal = useStudentLeaveCalendar(month);
  const shiftMonth = (n: number) => {
    const d = parseIsoDay(`${month}-01`);
    setMonth(isoDay(new Date(d.getFullYear(), d.getMonth() + n, 1)).slice(0, 7));
  };
  const byDate = useMemo(() => new Map((cal.data ?? []).map((d) => [d.date, d])), [cal.data]);
  const days = useMemo(
    () =>
      Object.fromEntries(
        (cal.data ?? []).flatMap((d) =>
          d.holiday ? [[d.date, { tone: "holiday" as DayTone, label: d.holiday }]] : d.people.length ? [[d.date, { tone: "excused" as DayTone, label: `${d.people.length} on leave: ${d.people.map((p) => p.name).join(", ")}` }]] : [],
        ),
      ),
    [cal.data],
  );
  return (
    <Card
      title="Leave Calendar"
      icon={CalendarDays}
      actions={
        <Button variant="link" size="sm" className="px-0" onClick={onViewAll}>
          View All
        </Button>
      }
    >
      <div className="mb-3 flex items-center justify-between">
        <IconButton icon={ChevronLeft} label="Previous month" size="sm" onClick={() => shiftMonth(-1)} />
        <p className="text-sm font-semibold text-fg" aria-live="polite">
          {formatMonth(`${month}-01`)}
        </p>
        <IconButton icon={ChevronRight} label="Next month" size="sm" onClick={() => shiftMonth(1)} />
      </div>
      {cal.isPending ? (
        <Skeleton className="h-72 w-full" />
      ) : (
        <MonthCalendar
          month={parseIsoDay(`${month}-01`)}
          days={days}
          today={today}
          compact
          weekStartsOn={1}
          renderDay={(iso) => {
            const people = byDate.get(iso)?.people ?? [];
            return people.length ? <AvatarGroup items={people.map((p) => ({ id: p.id, name: p.name, imageUrl: p.photoUrl ?? undefined }))} size="xs" maxVisible={1} /> : null;
          }}
        />
      )}
    </Card>
  );
}

const TYPE_ORDER: StudentLeaveType[] = ["sick", "family", "event", "other"];

export function LeaveByTypeCard() {
  const q = useLeaveByType();
  return (
    <Card title="Leave by Type" icon={PieChart}>
      <AsyncContent query={q} skeleton={<ChartSkeleton height="h-44" />} isEmpty={(d) => d.every((x) => x.count === 0)} empty={{ title: "No leave yet", icon: PieChart }}>
        {(rows) => {
          const ordered = TYPE_ORDER.map((t) => rows.find((r) => r.type === t) ?? { type: t, count: 0, pct: 0 });
          const top = [...ordered].sort((a, b) => b.count - a.count)[0];
          return (
            <div className="grid items-center gap-4 sm:grid-cols-2">
              <DonutChart
                bare
                title="Leave requests by type"
                data={ordered.map((r, i) => ({ label: STUDENT_LEAVE_TYPE[r.type].label, value: r.count, color: seriesColor(i) }))}
                center={{ value: `${top.pct}%`, label: STUDENT_LEAVE_TYPE[top.type].label }}
                height={170}
              />
              <ul className="space-y-2.5">
                {ordered.map((r, i) => (
                  <li key={r.type} className="flex items-center gap-2 text-body">
                    <span aria-hidden className="h-2.5 w-2.5 rounded-pill" style={{ background: seriesColor(i) }} />
                    <span className="flex-1 text-fg">{STUDENT_LEAVE_TYPE[r.type].label}</span>
                    <span className="font-semibold tabular text-fg">{r.pct}%</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        }}
      </AsyncContent>
    </Card>
  );
}

/* ── Dialogs ──────────────────────────────────────────────────────────── */

export function RejectStudentLeaveDialog({ leave, onOpenChange }: { leave: StudentLeaveRequest | null; onOpenChange: (open: boolean) => void }) {
  const reject = useRejectStudentLeave();
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (leave) {
      setReason("");
      setTouched(false);
    }
  }, [leave]);
  const submit = () => {
    setTouched(true);
    if (!leave || !reason.trim()) return;
    reject.mutate(
      { id: leave.id, reason: reason.trim() },
      {
        onSuccess: () => {
          toast.success(`Leave rejected for ${leave.student.name}.`, { description: "The parent is told the reason in the app." });
          onOpenChange(false);
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't reject the leave."),
      },
    );
  };
  return (
    <Dialog open={Boolean(leave)} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-card border-border bg-surface">
        <DialogHeader>
          <DialogTitle>Reject leave request</DialogTitle>
          <DialogDescription>{leave ? `${leave.student.name} · ${formatLeaveRange(leave.from, leave.to, leave.days)}` : ""}</DialogDescription>
        </DialogHeader>
        <FormField label="Reason for the parent" required error={touched && !reason.trim() ? "Tell the parent why" : undefined}>
          <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. An exam falls on these dates — please attend." />
        </FormField>
        <DialogFooter className="gap-2">
          <Button variant="outline" shape="pill" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button permission="attendance.approve" variant="danger" shape="pill" onClick={submit} loading={reject.isPending}>
            Reject
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Attachment preview: PDFs open as a (generated sample) document, photos show a placeholder. */
export function AttachmentPreviewDialog({ leave, onOpenChange }: { leave: StudentLeaveRequest | null; onOpenChange: (open: boolean) => void }) {
  const att = leave?.attachment ?? null;
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!leave || att?.kind !== "pdf") return;
    const u = URL.createObjectURL(samplePdfBlob(`${att.name} — ${leave.student.name}`, `Leave ${leave.from} to ${leave.to} (mock attachment)`));
    setUrl(u);
    return () => {
      URL.revokeObjectURL(u);
      setUrl(null);
    };
  }, [leave, att]);
  return (
    <Dialog open={Boolean(leave)} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl rounded-card border-border bg-surface">
        <DialogHeader>
          <DialogTitle>{att?.name ?? "Attachment"}</DialogTitle>
          <DialogDescription>{leave ? `From ${leave.submittedBy === "Student" ? leave.student.name : `${leave.submittedBy.toLowerCase()} of ${leave.student.name}`} · ${leave.classLabel}` : ""}</DialogDescription>
        </DialogHeader>
        {att?.kind === "pdf" ? (
          url ? <iframe title={att.name} src={url} className="h-[28rem] w-full rounded-tile border border-border" /> : <Skeleton className="h-[28rem] w-full" />
        ) : (
          <div className="flex h-72 flex-col items-center justify-center gap-3 rounded-tile bg-gradient-to-br from-surface-muted to-info-soft text-fg-muted">
            {att?.kind === "image" ? <ImageIcon className="h-12 w-12" aria-hidden /> : <FileText className="h-12 w-12" aria-hidden />}
            <p className="text-sm">Photo preview appears here once uploads are stored (mock data).</p>
          </div>
        )}
        <DialogFooter>
          <Button shape="pill" variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const TYPE_OPTIONS = TYPE_ORDER.map((t) => ({ value: t, label: STUDENT_LEAVE_TYPE[t].label }));

export function AddStudentLeaveDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const today = attendanceToday();
  const add = useAddStudentLeave();
  const [q, setQ] = useState("");
  const [student, setStudent] = useState<{ id: string; name: string; classLabel: string } | null>(null);
  const [type, setType] = useState<StudentLeaveType>("sick");
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [reason, setReason] = useState("");
  const [file, setFile] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const search = useStudentSearch(q, open && !student);
  useEffect(() => {
    if (!open) return;
    setQ("");
    setStudent(null);
    setType("sick");
    setFrom(today);
    setTo(today);
    setReason("");
    setFile(null);
    setTouched(false);
  }, [open, today]);
  const datesOk = to >= from;
  const submit = () => {
    setTouched(true);
    if (!student || !reason.trim() || !datesOk) return;
    add.mutate(
      { studentId: student.id, type, from, to, reason: reason.trim(), attachmentName: file },
      {
        onSuccess: () => {
          toast.success(`Leave request added for ${student.name}.`, { description: "It's waiting in Pending." });
          onOpenChange(false);
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't add the leave."),
      },
    );
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg rounded-card border-border bg-surface">
        <DialogHeader>
          <DialogTitle>Add leave</DialogTitle>
          <DialogDescription>For requests that come in by phone or at the office.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <FormField label="Student" required error={touched && !student ? "Choose a student" : undefined}>
            {student ? (
              <div className="flex items-center gap-3 rounded-tile border border-border px-3 py-2">
                <PersonAvatar name={student.name} size="sm" />
                <span className="flex-1 text-sm text-fg">
                  {student.name} · {student.classLabel}
                </span>
                <Button variant="link" size="sm" onClick={() => setStudent(null)}>
                  Change
                </Button>
              </div>
            ) : (
              <div className="space-y-2">
                <SearchField value={q} onChange={setQ} placeholder="Search student…" label="Search students" />
                <ul className="max-h-40 space-y-1 overflow-y-auto">
                  {(search.data ?? []).map((s) => (
                    <li key={s.id}>
                      <button type="button" onClick={() => setStudent(s)} className="flex w-full items-center gap-3 rounded-tile px-3 py-1.5 text-left hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
                        <PersonAvatar name={s.name} src={s.photoUrl} size="xs" />
                        <span className="flex-1 text-sm text-fg">{s.name}</span>
                        <span className="text-xs text-fg-muted">{s.classLabel}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </FormField>
          <FormField label="Type">
            <SegmentedControl options={TYPE_OPTIONS} value={type} onChange={setType} semantics="radio" ariaLabel="Leave type" size="sm" stretch />
          </FormField>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="From" required>
              <DateInput value={from} onChange={(e) => setFrom(e.target.value)} />
            </FormField>
            <FormField label="To" required error={touched && !datesOk ? "The end is before the start" : undefined}>
              <DateInput value={to} min={from} onChange={(e) => setTo(e.target.value)} />
            </FormField>
          </div>
          <FormField label="Reason" required error={touched && !reason.trim() ? "Add a reason" : undefined}>
            <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
          </FormField>
          <FormField label="Attachment">
            {file ? (
              <p className="flex items-center gap-2 text-sm text-fg">
                <Paperclip className="h-4 w-4 text-fg-muted" aria-hidden />
                {file}
                <Button variant="link" size="sm" onClick={() => setFile(null)}>
                  Remove
                </Button>
              </p>
            ) : (
              <FileDropzone compact accept=".pdf,.jpg,.jpeg,.png" maxBytes={5 * 1024 * 1024} hint="PDF or photo · Max 5 MB" onFiles={([f]) => setFile(f.name)} onError={(m) => toast.error(m)} />
            )}
          </FormField>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" shape="pill" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button permission="attendance.create" shape="pill" onClick={submit} loading={add.isPending}>
            Add Leave
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const POLICY: { title: string; points: string[] }[] = [
  { title: "Requesting leave", points: ["Parents request leave in the Parent App or at the office.", "Request at least one day ahead except for sickness.", "Sick leave of 3 days or more needs a medical note."] },
  { title: "Approval", points: ["Class teachers and the principal can approve.", "Requests are answered within one school day.", "Leave on exam days is approved only with a medical note."] },
  { title: "Attendance", points: ["Approved leave marks the student Excused, not Absent.", "Excused days don't count towards the at-risk threshold.", "More than 10 days of leave in a term is reviewed with the parents."] },
];

export function LeavePolicyDrawer({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange} title="Student leave policy" description="What parents and staff agree to.">
      <div className="space-y-6">
        {POLICY.map((s) => (
          <section key={s.title}>
            <h3 className="text-sm font-semibold text-fg">{s.title}</h3>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-fg-muted">
              {s.points.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Drawer>
  );
}
