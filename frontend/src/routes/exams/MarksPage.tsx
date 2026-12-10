import { useEffect, useRef, useState } from "react";
import { AlertTriangle, ArrowRight, BarChart3, Check, CheckCheck, CheckCircle2, CircleAlert, FlaskConical, Grid3x3, Hourglass, Lock, PenLine, ShieldCheck, Sparkles, Undo2 } from "lucide-react";
import { useParams } from "react-router-dom";
import { toast } from "sonner";

import { useCan } from "@/components/access/useAccess";
import { withTwoStep } from "@/components/access/twoStep";
import { AISuggestionRow } from "@/components/ai/AISuggestionRow";
import { ExportMenu, type ExportFormat } from "@/components/attendance/ExportMenu";
import { PillBarChart } from "@/components/charts/ColumnChart";
import { RingChart } from "@/components/charts/RingChart";
import { ExamPage } from "@/components/exams/ExamPage";
import { ExamSwitcher } from "@/components/exams/ExamSwitcher";
import { formatDay, formatStamp } from "@/components/exams/meta";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Drawer } from "@/components/ui/drawer";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { IconTile } from "@/components/ui/IconTile";
import { KpiCard } from "@/components/ui/KpiCard";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { Skeleton } from "@/components/ui/skeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { StatusLegend, StatusMatrix, type MatrixStatusDef } from "@/components/ui/StatusMatrix";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  useAcceptFlag,
  useApproveAllVerified,
  useApproveSheet,
  useAskTeacher,
  useLockMarks,
  useMarks,
  useMarksFlagsInsight,
  useMarksSheet,
  useReturnSheet,
  useSimulateMarks,
  useUpdateMark,
} from "@/hooks/exams/useExamWorkflows";
import { useUrlState } from "@/hooks/useUrlState";
import { downloadTable } from "@/lib/exportTable";
import { validateEntry } from "@/lib/exams/marksValidation";
import { cn } from "@/lib/utils";
import { examService } from "@/services/examService";
import type { MarksOverview, MarksSheetRow, MarksSheetView, MatrixStatus } from "@/types/exam";
import { formatNumber } from "@/lib/format";
import { auditService } from "@/services/auditService";

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Couldn't do that. Please try again.");
const shortName = (name: string) => name.replace(/^(Mr|Ms|Mrs|Dr)\.\s+/, "");
const gradeOf = (sectionId: string) => Number(sectionId.slice(1, sectionId.indexOf("-")));

const STATUS: Record<MatrixStatus, MatrixStatusDef> = {
  approved: { label: "Approved", className: "bg-exam-approved-soft text-exam-approved", icon: Check },
  verified: { label: "Verified", className: "bg-exam-in-progress-soft text-exam-in-progress", icon: ShieldCheck },
  entered: { label: "Entered", className: "bg-primary-soft/60 text-fg", icon: CheckCheck },
  "in-progress": { label: "In Progress", className: "bg-exam-in-progress-soft text-exam-in-progress", icon: Hourglass, hatched: true },
  flagged: { label: "Flagged", className: "bg-exam-pending-review-soft text-exam-pending-review", icon: AlertTriangle },
  returned: { label: "Returned", className: "bg-exam-redo-soft text-exam-redo", icon: Undo2 },
  "not-started": { label: "Not Started", className: "bg-exam-draft-soft text-exam-draft", icon: PenLine },
};
const LEGEND: MatrixStatus[] = ["approved", "verified", "entered", "in-progress", "flagged"];
const REASON_TONE = { "sudden-jump": "warning", "above-full-marks": "danger", "class-outlier": "info", "possible-typo": "violet", missing: "neutral" } as const;
const GROUPS = [
  { value: "upper", label: "Classes 6–10", test: (g: number) => g >= 6 },
  { value: "lower", label: "Classes 1–5", test: (g: number) => g <= 5 },
  { value: "all", label: "All classes", test: () => true },
] as const;

type Flag = MarksOverview["flags"][number];
type SheetRef = { sectionId: string; subjectId: string; studentId?: string };

/** Exams › Marks Entry & Approval (design image 9). */
export function MarksPage() {
  const { examId = "" } = useParams();
  const q = useMarks(examId);
  if (q.isPending) return <PageSkeleton variant="list" />;
  if (q.isError || !q.data)
    return (
      <Card className="p-card">
        <ErrorState onRetry={() => void q.refetch()} />
      </Card>
    );
  return <Marks view={q.data} />;
}

function Marks({ view }: { view: MarksOverview }) {
  const canAsk = useCan("exams.approve");
  const examId = view.exam.id;
  const [url, setUrl] = useUrlState({ class: "", subject: "", status: "", classes: "" });
  const [sheetOpen, setSheetOpen] = useState<SheetRef | null>(null);
  const [confirm, setConfirm] = useState<"approve-all" | "lock" | null>(null);
  const [allFlags, setAllFlags] = useState(false);
  const approveAll = useApproveAllVerified();
  const lock = useLockMarks();
  const accept = useAcceptFlag();
  const ask = useAskTeacher();
  const simulate = useSimulateMarks();
  const insight = useMarksFlagsInsight(examId);
  const k = view.kpis;
  const verifiedReady = Object.values(view.cells).filter((s) => s === "verified").length;
  const firstFlag = view.flags[0];
  const selected = url.class && url.subject ? { rowId: url.class, colId: url.subject } : firstFlag ? { rowId: firstFlag.sectionId, colId: firstFlag.subjectId } : view.sections[0] ? { rowId: view.sections[0].id, colId: view.subjects[0].id } : null;
  // The class group that holds the selected row, unless one was chosen.
  const group = GROUPS.find((g) => g.value === url.classes) ?? GROUPS[0];
  const rows = view.sections.filter((s) => group.test(gradeOf(s.id))).sort((a, b) => a.short.localeCompare(b.short, undefined, { numeric: true }));
  const legend = [...LEGEND, ...(["returned", "not-started"] as const).filter((s) => rows.some((r) => view.subjects.some((c) => view.cells[`${r.id}|${c.id}`] === s)))];

  const exportMarks = async (format: ExportFormat) => {
    try {
      const data = await examService.exportMarks(examId);
      if (!data.length) return toast.info("No marks to export yet.");
      if (format === "pdf") return toast.info("Use Excel or CSV for marks; report cards print as PDF.");
      await downloadTable({ filename: `marks-${view.exam.name.toLowerCase().replace(/\s+/g, "-")}`, sheet: "Marks", headers: ["Class", "Roll", "Student", "Subject", "Theory", "Practical", "Total"], rows: data }, format);
      auditService.logExport({ module: "exams", what: `Mark ledger exported: ${view.exam.name}`, rows: data.length });
      toast.success("Marks exported.");
    } catch (e) {
      toast.error(errorText(e));
    }
  };

  const flagColumns: DataTableColumn<Flag>[] = [
    {
      key: "student",
      header: "Student",
      card: "title",
      render: (f) =>
        f.student ? (
          <span className="flex items-center gap-2">
            <PersonAvatar name={f.student.name} src={f.student.photoUrl} size="xs" />
            <span className="max-w-[5.75rem] truncate text-xs font-medium text-fg">{f.student.name}</span>
          </span>
        ) : (
          <span className="flex h-6 items-center text-xs text-fg-muted">Whole class</span>
        ),
    },
    { key: "class", header: "Class", align: "center", render: (f) => <span className="tabular">{f.sectionShort}</span> },
    { key: "subject", header: "Subject", hideOnMobile: true, render: (f) => <span className="text-xs">{f.subjectName}</span> },
    { key: "marks", header: "Marks", align: "center", render: (f) => <span className="tabular">{f.student ? f.marks : "—"}</span> },
    { key: "reason", card: "full", header: "Reason", render: (f) => (
      <StatusChip tone={REASON_TONE[f.type]} className="max-w-[8.75rem] px-2 text-2xs" title={f.message}>
        <span className="truncate">{f.message}</span>
      </StatusChip>
    ) },
    { key: "teacher", card: "hidden", header: "Teacher", align: "center", hideOnMobile: true, render: (f) => (f.teacher ? <PersonAvatar name={f.teacher.name} src={f.teacher.photoUrl} size="xs" className="mx-auto" /> : "—") },
    {
      key: "actions",
      header: "Actions",
      card: "full",
      align: "right",
      render: (f) => (
        <span className="flex justify-end gap-0.5">
          <Button size="xs" variant="outline" shape="pill" className="px-1.5" onClick={() => (setAllFlags(false), setSheetOpen({ sectionId: f.sectionId, subjectId: f.subjectId, studentId: f.studentId ?? undefined }))}>
            View
          </Button>
          <Button permission="exams.approve" size="xs" variant="outline" shape="pill" className="px-1.5" loading={ask.isPending && ask.variables?.[0] === f.id} onClick={() => ask.mutate([f.id], { onSuccess: () => toast.success(`${f.teacher?.name ?? "The teacher"} was asked to check.`), onError: (e) => toast.error(errorText(e)) })}>
            Ask teacher
          </Button>
          <Button size="xs" shape="pill" className="px-2" loading={accept.isPending && accept.variables === f.id} onClick={() => accept.mutate(f.id, { onSuccess: () => toast.success("Flag cleared — the mark stays as entered."), onError: (e) => toast.error(errorText(e)) })}>
            Accept
          </Button>
        </span>
      ),
    },
  ];
  const flagTable = (
    <DataTable caption="Flagged marks entries" columns={flagColumns} rows={view.flags} rowKey={(f) => f.id} density="tight" minWidth="min-w-[40rem]" cardsOnPhone empty={{ title: "No flags", description: "Every entry passed the checks.", icon: Check }} />
  );

  const noMarks = !Object.values(view.cells).some((s) => s !== "not-started");

  return (
    <ExamPage
      title="Marks Entry"
      description="Teachers enter marks — the system checks them, you approve."
      crumbs={[{ label: "Marks" }]}
      actions={
        <>
          <ExamSwitcher examId={examId} className="w-40" />
          <ExportMenu permission="exams.export" onExport={(f) => void exportMarks(f)} disabled={noMarks} />
          <Button permission="exams.approve" size="lg" shape="pill" disabled={!verifiedReady} onClick={() => setConfirm("approve-all")}>
            <CheckCheck aria-hidden />
            Approve All Verified
          </Button>
        </>
      }
    >
      {noMarks ? (
        <Card className="p-card">
          <EmptyState
            icon={PenLine}
            title="No marks entered yet"
            description={`Teachers enter marks after the exam (${formatDay(view.exam.endDate)}). Every entry is checked for typos, jumps and marks above full marks.`}
            action={
              import.meta.env.DEV && view.canSimulate ? (
                <Button permission="exams.approve" shape="pill" variant="outline" loading={simulate.isPending} onClick={() => simulate.mutate(examId, { onSuccess: (r) => toast.success(`Simulated: ${r?.sheets ?? 0} marks sheets entered, ${r?.flags ?? 0} flagged.`), onError: (e) => toast.error(errorText(e)) })}>
                  <FlaskConical aria-hidden />
                  Simulate teachers entering marks (dev)
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <Stagger className="space-y-grid">
          <div className="grid gap-grid sm:grid-cols-2 min-[1360px]:grid-cols-4">
            <StaggerItem>
              <KpiCard
                highlighted
                iconStyle="tile"
                label="Entry Progress"
                wrapLabel
                leading={<RingChart value={k.progress} showValue size="md" thickness={6} tone="inverse" className="self-center" label={`${k.progress}% of marks entered`} />}
                valueCaption={`${formatNumber(k.students)} students · ${k.papers} papers`}
                headerAside={<CheckCircle2 className="h-7 w-7" aria-hidden />}
                className="[&_h3]:mt-1 [&_p]:text-xs"
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard iconStyle="tile" iconTone="info" icon={ShieldCheck} label="Verified" value={k.verified} unit="sheets" valueSize="lg" className="border-info/20 bg-info-soft/50" />
            </StaggerItem>
            <StaggerItem>
              <KpiCard iconStyle="tile" iconRound iconTone="warning" icon={CircleAlert} tone={k.flagged ? "warning" : "success"} label="Flagged" value={k.flagged} valueSize="lg" />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                iconStyle="tile"
                tone="success"
                icon={Lock}
                label={k.locked ? "Entry Locked" : "Entry Locks"}
                value={k.lockDate ? `on ${formatDay(k.lockDate)}` : "Not set"}
                valueSize="lg"
                headerAside={
                  k.locked ? undefined : (
                    <Button permission="exams.approve" size="xs" variant="outline" shape="pill" onClick={() => setConfirm("lock")}>
                      Lock now
                    </Button>
                  )
                }
              />
            </StaggerItem>
          </div>

          <StaggerItem>
            <Card
              title="Class × Subject Progress"
              wrapHeader
              icon={Grid3x3}
              actions={
                <div className="flex flex-wrap items-center justify-end gap-3">
                  <StatusLegend statuses={STATUS} only={legend} className="hidden lg:flex" />
                  <PremiumSelect aria-label="Classes shown" size="pill" className="w-36 [&_button]:h-8" value={group.value} onChange={(classes) => setUrl({ classes: classes === "upper" ? "" : classes })} options={GROUPS.map((g) => ({ value: g.value, label: g.label }))} />
                </div>
              }
            >
              <StatusMatrix
                caption="Marks status by class and subject"
                density="compact"
                maxHeight="max-h-[17.75rem]"
                rows={rows.map((s) => ({ id: s.id, label: s.short }))}
                columns={view.subjects.map((s) => ({ id: s.id, label: s.name }))}
                statusOf={(r, c) => view.cells[`${r}|${c}`] ?? "not-started"}
                emptyOf={(r, c) => !!view.notTaught?.includes(`${r}|${c}`)}
                statuses={STATUS}
                selected={selected}
                onSelect={(r, c) => setUrl({ class: r, subject: c })}
              />
              <StatusLegend statuses={STATUS} only={legend} className="mt-2 justify-start lg:hidden" />
            </Card>
          </StaggerItem>

          <div className="grid gap-grid min-[1360px]:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <StaggerItem className="min-w-0">
              <Card
                title="Flagged Entries"
                icon={CircleAlert}
                className="h-full"
                actions={
                  <Button size="sm" variant="outline" shape="pill" onClick={() => setAllFlags(true)} disabled={!view.flags.length}>
                    View All
                    <ArrowRight aria-hidden />
                  </Button>
                }
              >
                <div className="relative max-h-[13rem] overflow-y-auto">{flagTable}</div>
              </Card>
            </StaggerItem>
            <StaggerItem className="min-w-0">{selected && <SheetDetail key={`${selected.rowId}-${selected.colId}`} examId={examId} sectionId={selected.rowId} subjectId={selected.colId} locked={k.locked} onOpenSheet={() => setSheetOpen({ sectionId: selected.rowId, subjectId: selected.colId })} />}</StaggerItem>
          </div>

          {insight.data && (
            <StaggerItem>
              <Card variant="ai" className="px-card py-2.5">
                <AISuggestionRow
                  icon={Sparkles}
                  appearance="plain"
                  text={insight.data.text}
                  actionLabel={canAsk ? insight.data.action?.label : undefined}
                  doneLabel="Sent"
                  onAction={async () => {
                    const ids = insight.data?.action?.payload?.flagIds?.split(",").filter(Boolean) ?? [];
                    try {
                      const n = await ask.mutateAsync(ids);
                      toast.success(`Teachers asked to confirm ${n} ${n === 1 ? "entry" : "entries"}.`);
                    } catch (e) {
                      toast.error(errorText(e));
                      throw e;
                    }
                  }}
                />
              </Card>
            </StaggerItem>
          )}
        </Stagger>
      )}

      <Drawer open={allFlags} onOpenChange={setAllFlags} title="Flagged entries" description={`${view.flags.length} to check`} widthClassName="max-w-4xl">
        <div className="p-5">{flagTable}</div>
      </Drawer>
      {sheetOpen && <MarksSheetDrawer examId={examId} {...sheetOpen} onClose={() => setSheetOpen(null)} />}
      <ConfirmDialog
        open={confirm === "approve-all"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={`Approve ${verifiedReady} verified ${verifiedReady === 1 ? "sheet" : "sheets"}?`}
        description="Sheets with open flags stay as they are. Approved marks go into the results."
        confirmLabel="Approve all"
        loading={approveAll.isPending}
        onConfirm={() => withTwoStep("exams.approve", () => approveAll.mutate(examId, { onSuccess: (n) => (setConfirm(null), toast.success(`${n} sheets approved.`)), onError: (e) => (setConfirm(null), toast.error(errorText(e))) }))}
      />
      <ConfirmDialog
        open={confirm === "lock"}
        onOpenChange={(o) => !o && setConfirm(null)}
        variant="danger"
        title="Lock marks entry now?"
        description="Teachers can't change marks after this."
        confirmLabel="Lock"
        loading={lock.isPending}
        onConfirm={() => withTwoStep("exams.approve", () => lock.mutate(examId, { onSuccess: () => (setConfirm(null), toast.success("Marks entry locked.")), onError: (e) => (setConfirm(null), toast.error(errorText(e))) }))}
      />
    </ExamPage>
  );
}

function SheetDetail({ examId, sectionId, subjectId, locked, onOpenSheet }: { examId: string; sectionId: string; subjectId: string; locked: boolean; onOpenSheet: () => void }) {
  const q = useMarksSheet(examId, sectionId, subjectId);
  const approve = useApproveSheet();
  const ret = useReturnSheet();
  const [returning, setReturning] = useState(false);
  const [note, setNote] = useState("");
  const v = q.data;
  const open = v && v.sheet.status !== "approved" && v.sheet.status !== "not-started";
  const returnButton = (
    <Button variant="ai-outline" size="sm" shape="pill" className="h-auto min-h-9 w-full whitespace-normal py-1.5 leading-tight" disabled={locked || !open} onClick={() => (setNote(""), setReturning(true))}>
      <Undo2 aria-hidden />
      Return for correction
    </Button>
  );
  return (
    <Card
      title={v ? `Class ${v.sectionShort} · ${v.subject.fullName ?? v.subject.name}` : "Marks sheet"}
      icon={BarChart3}
      className="h-full"
      actions={
        <Button size="sm" variant="outline" shape="pill" onClick={onOpenSheet}>
          Open sheet
        </Button>
      }
    >
      {q.isError ? (
        <ErrorState compact onRetry={() => void q.refetch()} />
      ) : !v ? (
        <Skeleton className="h-48 rounded-tile" />
      ) : (
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_10.5rem]">
          <div className="min-w-0">
            <dl className="grid grid-cols-3 divide-x divide-border">
              {[
                { label: "Avg Marks", value: `${v.stats.avg}%` },
                { label: "Highest", value: v.stats.highest },
                { label: "Pass Rate", value: `${v.stats.passRate}%` },
              ].map((s, i) => (
                <div key={s.label} className={cn(i > 0 && "pl-3")}>
                  <dt className="text-xs text-fg">{s.label}</dt>
                  <dd className="text-xl font-semibold tabular text-fg">{s.value}</dd>
                </div>
              ))}
            </dl>
            <PillBarChart
              title={`Class ${v.sectionShort} ${v.subject.name}: share of students by marks band`}
              data={v.stats.histogram}
              height={72}
              max={Math.max(50, Math.ceil(Math.max(...v.stats.histogram.map((h) => h.value)) / 25) * 25)}
              yTicks={[0, 25, 50]}
              formatTick={(t) => `${t}%`}
              formatValue={(x) => `${x}%`}
              radius={3}
              defaultActive={-1}
              tone={(d, _i, max) => ((d.value ?? 0) >= max * 0.6 ? "mid" : "light")}
            />
          </div>
          <div className="flex flex-col gap-2.5 border-border sm:border-l sm:pl-3">
            <div className="flex items-center gap-2.5">
              {v.teacher ? <PersonAvatar name={v.teacher.name} src={v.teacher.photoUrl} size="md" /> : <IconTile icon={PenLine} tone="neutral" />}
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-fg">{v.teacher ? shortName(v.teacher.name) : "No teacher"}</p>
                <p className="text-xs text-fg">{v.sheet.submittedAt ? `Submitted ${formatDay(v.sheet.submittedAt.slice(0, 10))}` : "Not submitted"}</p>
              </div>
            </div>
            <StatusChip tone={v.sheet.status === "approved" ? "exam-approved" : v.sheet.status === "returned" ? "exam-redo" : "exam-in-progress"} className="self-start">
              {STATUS[v.sheet.status].label}
            </StatusChip>
            {v.sheet.note && <p className="text-xs text-fg-muted">“{v.sheet.note}”</p>}
            <div className="mt-auto space-y-2">
              {locked ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="block" tabIndex={0}>
                      {returnButton}
                    </span>
                  </TooltipTrigger>
                  <TooltipContent>Marks entry is locked, so sheets can't be returned.</TooltipContent>
                </Tooltip>
              ) : (
                returnButton
              )}
              <Button permission="exams.approve" className="w-full" shape="pill" disabled={!open} loading={approve.isPending} onClick={() => withTwoStep("exams.approve", () => approve.mutate({ examId, sectionId, subjectId }, { onSuccess: () => toast.success(`Class ${v.sectionShort} ${v.subject.name} approved.`), onError: (e) => toast.error(errorText(e)) }))}>
                <Check aria-hidden />
                {v.sheet.status === "approved" ? "Approved" : "Approve"}
              </Button>
            </div>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={returning}
        onOpenChange={setReturning}
        title="Return for correction"
        description={`${v?.teacher?.name ?? "The teacher"} gets your note and can change the marks again.`}
        confirmLabel="Return"
        loading={ret.isPending}
        onConfirm={() => ret.mutate({ examId, sectionId, subjectId, note }, { onSuccess: () => (setReturning(false), toast.success("Returned to the teacher.")), onError: (e) => toast.error(errorText(e)) })}
      >
        <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} aria-label="What to correct" placeholder="Practical marks above 25 for roll 12." />
      </ConfirmDialog>
    </Card>
  );
}

/** Spreadsheet-like marks sheet: arrows / Enter move between cells, Tab moves right; each change is checked and logged. */
function MarksSheetDrawer({ examId, sectionId, subjectId, studentId, onClose }: { examId: string; sectionId: string; subjectId: string; studentId?: string; onClose: () => void }) {
  const q = useMarksSheet(examId, sectionId, subjectId);
  const v = q.data;
  return (
    <Drawer
      open
      onOpenChange={(o) => !o && onClose()}
      title={v ? `Marks Sheet · Class ${v.sectionShort} ${v.subject.name}` : "Marks Sheet"}
      description={v ? `Full marks ${v.setup.theoryFM}${v.setup.practicalFM ? ` + ${v.setup.practicalFM} practical` : ""} · pass ${v.setup.passTheory}${v.locked ? " · locked, read only" : ""}` : undefined}
      widthClassName="max-w-3xl"
    >
      {q.isError ? <ErrorState onRetry={() => void q.refetch()} /> : !v ? <Skeleton className="m-5 h-96 rounded-tile" /> : <SheetGrid view={v} examId={examId} highlight={studentId} />}
    </Drawer>
  );
}

function SheetGrid({ view, examId, highlight }: { view: MarksSheetView; examId: string; highlight?: string }) {
  const update = useUpdateMark();
  const refs = useRef(new Map<string, HTMLInputElement>());
  const cols = view.setup.practicalFM ? (["theory", "practical"] as const) : (["theory"] as const);
  const [errors, setErrors] = useState<Record<string, string>>({});
  useEffect(() => {
    if (highlight) refs.current.get(`${highlight}|theory`)?.focus();
  }, [highlight]);
  const move = (r: number, c: number) => refs.current.get(`${view.rows[r]?.studentId}|${cols[c]}`)?.focus();
  const commit = (row: MarksSheetRow, col: "theory" | "practical", raw: string) => {
    if (view.locked) return;
    const value = raw.trim() === "" ? null : Number(raw);
    if (value === row[col]) return;
    const next = { theory: row.theory, practical: row.practical, absent: row.absent, [col]: value };
    const problems = value === null || Number.isFinite(value) ? validateEntry(next, view.setup) : ["Enter a number"];
    const key = `${row.studentId}|${col}`;
    if (problems.length) {
      setErrors((e) => ({ ...e, [key]: problems[0] }));
      return;
    }
    setErrors((e) => {
      const { [key]: _drop, ...rest } = e;
      void _drop;
      return rest;
    });
    update.mutate({ examId, studentId: row.studentId, subjectId: view.subject.id, patch: { [col]: value } }, { onError: (e) => setErrors((x) => ({ ...x, [key]: errorText(e) })) });
  };
  return (
    <div className="space-y-4 p-5">
      <p className="text-xs text-fg-muted" aria-live="polite">
        {Object.values(errors)[0] ?? (view.locked ? "Marks are locked for this exam. Arrow keys still move between cells." : "Arrow keys and Enter move between cells; Tab moves right. Changes save when you leave a cell and are logged.")}
      </p>
      <div className="relative overflow-auto rounded-tile border border-border/60">
        <table className="w-full text-sm" role="grid" aria-label="Marks sheet">
          <thead className="sticky top-0 bg-surface-muted text-xs text-fg-muted">
            <tr>
              <th scope="col" className="px-3 py-2 text-left">Roll</th>
              <th scope="col" className="px-3 py-2 text-left">Student</th>
              <th scope="col" className="px-3 py-2">Theory /{view.setup.theoryFM}</th>
              {view.setup.practicalFM > 0 && <th scope="col" className="px-3 py-2">Practical /{view.setup.practicalFM}</th>}
              <th scope="col" className="px-3 py-2 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {view.rows.map((row, r) => (
              <tr key={row.studentId} className={cn("border-t border-border", row.flag && "bg-warning-soft/60", highlight === row.studentId && "ring-2 ring-inset ring-primary")}>
                <td className="px-3 py-1.5 tabular text-fg-muted">{row.roll}</td>
                <td className="px-3 py-1.5 text-fg">
                  {row.name}
                  {row.flag && <span className="ml-2 text-xs text-warning">· {row.flag}</span>}
                </td>
                {cols.map((col, c) => {
                  const key = `${row.studentId}|${col}`;
                  return (
                    <td key={col} className="px-2 py-1 text-center">
                      <input
                        ref={(el) => {
                          if (el) refs.current.set(key, el);
                          else refs.current.delete(key);
                        }}
                        defaultValue={row.absent ? "" : (row[col] ?? "")}
                        placeholder={row.absent ? "AB" : "—"}
                        inputMode="decimal"
                        readOnly={view.locked}
                        aria-label={`${row.name} ${col} marks`}
                        aria-invalid={Boolean(errors[key])}
                        onBlur={(e) => commit(row, col, e.target.value)}
                        onKeyDown={(e) => {
                          const moves: Record<string, [number, number]> = { ArrowDown: [1, 0], Enter: [1, 0], ArrowUp: [-1, 0] };
                          if (moves[e.key]) {
                            e.preventDefault();
                            move(r + moves[e.key][0], c + moves[e.key][1]);
                          } else if (e.key === "ArrowRight" && (e.target as HTMLInputElement).selectionStart === (e.target as HTMLInputElement).value.length) move(r, Math.min(cols.length - 1, c + 1));
                          else if (e.key === "ArrowLeft" && (e.target as HTMLInputElement).selectionStart === 0) move(r, Math.max(0, c - 1));
                        }}
                        className={cn("h-8 w-20 rounded-control border bg-surface px-2 text-center tabular text-fg focus:outline-none focus:ring-2 focus:ring-primary/40", view.locked && "bg-surface-muted", errors[key] || row.errors.length ? "border-danger" : "border-border")}
                      />
                    </td>
                  );
                })}
                <td className="px-3 py-1.5 text-right font-semibold tabular text-fg">{row.absent ? "AB" : row.total}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {view.log.length > 0 && (
        <div>
          <p className="mb-1 text-sm font-medium text-fg">Change log</p>
          <ul className="space-y-1 text-xs text-fg-muted">
            {view.log.map((l) => (
              <li key={l.id}>
                {formatStamp(l.at)} · {l.by}: {l.text}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
