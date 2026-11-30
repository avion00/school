import { useMemo, useState, type ReactNode } from "react";
import { ArrowLeft, BarChart3, CalendarDays, Check, CheckCircle2, CircleX, ExternalLink, Grid3x3, GraduationCap, Rocket, Send, Star, Trophy, UsersRound } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";

import { ExportMenu, type ExportFormat } from "@/components/attendance/ExportMenu";
import { PillBarChart } from "@/components/charts/ColumnChart";
import { HorizontalBarChart } from "@/components/charts/HorizontalBarChart";
import { PublishResultsDialog } from "@/components/exams/PublishResultsDialog";
import { ExamPage } from "@/components/exams/ExamPage";
import { ExamSwitcher } from "@/components/exams/ExamSwitcher";
import { GradeChip } from "@/components/exams/Grades";
import { formatStamp, gradeTone } from "@/components/exams/meta";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { DateInput } from "@/components/ui/DateInput";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { SearchField } from "@/components/ui/FilterBar";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { PodiumCard } from "@/components/ui/PodiumCard";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatGroup } from "@/components/ui/StatGroup";
import { StatusChip } from "@/components/ui/StatusChip";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { usePublishResults, useResults, useSendReportCards, useStudentResult, useStudentSearch } from "@/hooks/exams/useExamWorkflows";
import { useUrlState } from "@/hooks/useUrlState";
import { downloadTable } from "@/lib/exportTable";
import { cn } from "@/lib/utils";
import { examService } from "@/services/examService";
import type { ResultRow, ResultsView, SubjectRefLite } from "@/types/exam";
import { reportPath } from "@/lib/reports/filters";
import { auditService } from "@/services/auditService";

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Couldn't do that. Please try again.");
const RANK_BADGE = ["bg-accent-gold text-fg", "bg-border text-fg", "bg-accent-orange text-primary-foreground"];

/** Exams › Results (design image 11). */
export function ResultsPage() {
  const { examId = "" } = useParams();
  const [url, setUrl] = useUrlState({ view: "class", section: "", student: "" });
  const q = useResults(examId, url.section || undefined);
  if (q.isPending) return <PageSkeleton />;
  if (q.isError || !q.data)
    return (
      <Card className="p-card">
        <ErrorState onRetry={() => void q.refetch()} />
      </Card>
    );
  return <Results view={q.data} mode={url.view === "student" ? "student" : "class"} studentId={url.student} onUrl={setUrl} />;
}

function resultColumns(subjects: SubjectRefLite[], onView: (studentId: string) => void): DataTableColumn<ResultRow>[] {
  return [
    {
      key: "rank",
      header: "#",
      card: "title",
      width: "w-8",
      render: (r) =>
        r.rank && r.rank <= 3 ? (
          <span className={cn("flex h-5 w-5 items-center justify-center rounded-pill text-2xs font-bold", RANK_BADGE[r.rank - 1])} aria-label={`Rank ${r.rank}`}>
            {r.rank}
          </span>
        ) : (
          <span className="pl-1.5 tabular text-fg">{r.rank ?? "—"}</span>
        ),
      sortValue: (r) => r.rank ?? 999,
    },
    {
      key: "student",
      header: "Student",
      card: "title",
      render: (r) => (
        <span className="flex items-center gap-2">
          <PersonAvatar name={r.name} src={r.photoUrl} size="xs" />
          <span className="max-w-[8rem] truncate font-medium text-fg">{r.name}</span>
        </span>
      ),
      sortValue: (r) => r.name,
    },
    ...subjects.map((s) => ({
      key: s.id,
      header: s.name,
      align: "center" as const,
      hideOnMobile: true,
      render: (r: ResultRow) => {
        const x = r.subjects.find((y) => y.subjectId === s.id);
        return x ? <GradeChip grade={x.absent ? "AB" : x.grade} tone={x.absent ? "grade-ng" : gradeTone(x.grade)} className="h-5 min-w-8 rounded-control px-1.5" /> : "—";
      },
    })),
    { key: "pct", header: "Total %", align: "center", render: (r) => <span className="font-medium tabular">{r.percentage.toFixed(1)}%</span>, sortValue: (r) => r.percentage },
    { key: "gpa", header: "GPA", align: "center", render: (r) => <span className="font-medium tabular">{r.gpa?.toFixed(1) ?? "—"}</span>, sortValue: (r) => r.gpa ?? 0 },
    {
      key: "result",
      header: "Result",
      card: "title",
      align: "center",
      render: (r) =>
        r.result === "pass" ? (
          <StatusChip tone="success" className="h-5 min-w-12 justify-center">Pass</StatusChip>
        ) : r.result === "withheld" ? (
          <StatusChip tone="warning" className="h-5">Withheld</StatusChip>
        ) : (
          <Tooltip>
            <TooltipTrigger asChild>
              <span tabIndex={0}>
                <StatusChip tone="danger" className="h-5 min-w-12 justify-center">Fail</StatusChip>
                <span className="sr-only">: {r.failedSubjects.map((id) => subjects.find((s) => s.id === id)?.name ?? id).join(", ")}</span>
              </span>
            </TooltipTrigger>
            <TooltipContent>Failed: {r.failedSubjects.map((id) => subjects.find((s) => s.id === id)?.name ?? id).join(", ")}</TooltipContent>
          </Tooltip>
        ),
    },
    {
      key: "action",
      header: "Action",
      card: "hidden",
      align: "center",
      render: (r) => (
        <button
          type="button"
          onClick={(e) => (e.stopPropagation(), onView(r.studentId))}
          className="rounded-sm text-body font-semibold text-info hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
          aria-label={`View ${r.name}'s result`}
        >
          View
        </button>
      ),
    },
  ];
}

const sectionTitle = (short: string) => (short ? `Class ${short.replace(/[A-Z]+$/, "")} · Section ${short.replace(/^\d+/, "")}` : "Class");

function Results({ view, mode, studentId, onUrl }: { view: ResultsView; mode: "class" | "student"; studentId: string; onUrl: (p: Partial<{ view: string; section: string; student: string }>) => void }) {
  const examId = view.exam.id;
  const o = view.overview;
  const openStudent = (id: string) => onUrl({ view: "student", student: id });
  // `onUrl` is stable enough for the columns: they only change with the subjects.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const columns = useMemo(() => resultColumns(view.subjects, openStudent), [view.subjects]);
  const lowest = [...view.subjectPerformance].sort((a, b) => a.avg - b.avg)[0]?.subject.id;
  const sectionShort = view.sections.find((s) => s.id === view.sectionId)?.short ?? "";
  const toPublish = () => document.getElementById("publish")?.scrollIntoView({ behavior: "smooth", block: "center" });

  const exportResults = async (format: ExportFormat) => {
    const rows = await examService.exportResults(examId);
    if (!rows.length) return toast.info("No results yet.");
    if (format === "pdf") return toast.info("Report cards are the printable version — open Report Cards.");
    await downloadTable({ filename: `results-${examId}`, sheet: "Results", headers: ["Class", "Roll", "Student", ...view.subjects.map((s) => s.name), "Total %", "GPA", "Rank", "Result"], rows }, format);
    auditService.logExport({ module: "exams", what: `Results exported: ${view.exam.name}`, rows: rows.length });
    toast.success("Results exported.");
  };

  return (
    <ExamPage
      title="Results"
      description="Calculated automatically from approved marks and your grading rules."
      crumbs={[{ label: "Results" }]}
      actions={
        <>
          <ExamSwitcher examId={examId} className="w-40" />
          <SegmentedControl ariaLabel="View" variant="surface" size="md" value={mode} onChange={(v) => onUrl({ view: v === "class" ? "" : v })} options={[{ value: "class", label: "By Class" }, { value: "student", label: "By Student" }]} />
          <ExportMenu permission="exams.export" onExport={(f) => void exportResults(f)} disabled={!o.students} />
          {o.students > 0 && view.sectionId && (
            <Button asChild variant="outline-primary" size="lg" shape="pill">
              <Link to={reportPath("mark-ledger", { exam: examId, classId: view.sectionId.split("-")[0], sectionId: view.sectionId.split("-")[1] })}>Mark Ledger</Link>
            </Button>
          )}
          {o.students > 0 && (
            <Button permission="exams.approve" size="lg" shape="pill" onClick={toPublish} disabled={mode === "student"}>
              {view.published ? <Check aria-hidden /> : <Send aria-hidden />}
              {view.published ? "Published" : "Publish Results"}
            </Button>
          )}
        </>
      }
    >
      {!o.students ? (
        <Card className="p-card">
          <EmptyState icon={GraduationCap} title="No results yet" description="Results appear as soon as marks are entered and approved." action={<Button asChild shape="pill"><Link to={`/exams/${examId}/marks`}>Open Marks</Link></Button>} />
        </Card>
      ) : mode === "student" ? (
        <StudentView examId={examId} studentId={studentId} onPick={(id) => onUrl({ student: id })} onBack={() => onUrl({ view: "", student: "" })} />
      ) : (
        <Stagger className="space-y-grid">
          <StaggerItem>
            <Card
              title="Result Overview"
              wrapHeader
              icon={BarChart3}
              bodyClassName="mt-1"
              actions={view.published ? <StatusChip tone="exam-published" dot>Published {view.exam.resultsPublishedAt ? formatStamp(view.exam.resultsPublishedAt) : ""}</StatusChip> : <StatusChip tone="warning" dot>Not published</StatusChip>}
            >
              <StatGroup
                layout="strip"
                iconStyle="plain"
                items={[
                  { label: "Students", value: o.students, icon: UsersRound, iconTone: "brand" },
                  { label: "Pass Rate", value: `${o.passRate}%`, icon: CheckCircle2, iconTone: "success", trend: o.passDelta !== null ? { value: Math.abs(o.passDelta), direction: o.passDelta >= 0 ? "up" : "down" } : undefined },
                  { label: "Avg GPA", value: o.avgGpa.toFixed(2), icon: GraduationCap, iconTone: "brand" },
                  { label: "A+ Students", value: o.aPlus, icon: Star, iconTone: "warning" },
                  { label: "Failed", value: o.failed, icon: CircleX, iconTone: "danger" },
                ]}
              />
            </Card>
          </StaggerItem>

          <div className="grid gap-grid min-[1360px]:grid-cols-[minmax(0,21fr)_minmax(0,10fr)]">
            <StaggerItem className="min-w-0">
              <Card
                title={sectionTitle(sectionShort)}
                icon={Grid3x3}
                className="h-full"
                actions={<PremiumSelect aria-label="Class" size="pill" className="w-32 [&_button]:h-9" value={view.sectionId} onChange={(section) => onUrl({ section })} options={view.sections.map((s) => ({ value: s.id, label: `Class ${s.short}` }))} />}
              >
                <DataTable empty={{ title: "No results for this class", description: "Approve its marks, then compute the results." }} caption={`Results of ${sectionTitle(sectionShort)}`} columns={columns} rows={view.rows} rowKey={(r) => r.studentId} density="tight" minWidth="min-w-[40rem]" cardsOnPhone stickyHeader maxHeight="max-h-[18.25rem]" onRowClick={(r) => openStudent(r.studentId)} rowLabel={(r) => `Open ${r.name}`} />
              </Card>
            </StaggerItem>
            <div className="grid content-start gap-grid md:grid-cols-2 min-[1360px]:grid-cols-1">
              <StaggerItem>
                <Card title="Grade Distribution" icon={BarChart3}>
                  <PillBarChart
                    title="Students by overall grade"
                    data={view.distribution.map((d) => ({ label: d.grade, value: d.count }))}
                    valueLabels
                    height={64}
                    radius={5}
                    maxBarSize={34}
                    defaultActive={-1}
                    tone={(d, _i, max) => ((d.value ?? 0) >= max ? "mid" : "light")}
                  />
                </Card>
              </StaggerItem>
              <StaggerItem>
                <Card title="Top 3 in School" icon={Trophy} bodyClassName="mt-1">
                  <PodiumCard variant="stage" entries={view.top.map((t) => ({ id: t.studentId, name: t.name, photoUrl: t.photoUrl, subtitle: `Class ${t.sectionShort}`, value: `GPA ${t.gpa?.toFixed(1) ?? "—"}` }))} />
                </Card>
              </StaggerItem>
            </div>
          </div>

          <div className="grid gap-grid min-[1360px]:grid-cols-[minmax(0,7fr)_minmax(0,10fr)]">
            <StaggerItem>
              <Card title="Subject Performance" icon={BarChart3} className="h-full">
                <HorizontalBarChart
                  title="Average % per subject"
                  data={view.subjectPerformance.map((s) => ({ id: s.subject.id, label: s.subject.fullName ?? s.subject.name, value: s.avg, tone: s.subject.id === lowest ? "warning" : "brand" }))}
                  max={100}
                  dense
                  reference={{ value: view.schoolAvg, label: `School Avg: ${view.schoolAvg}%` }}
                  referencePosition="bottom"
                  formatValue={(v) => `${v}%`}
                />
              </Card>
            </StaggerItem>
            <StaggerItem>
              <PublishCard view={view} />
            </StaggerItem>
          </div>
        </Stagger>
      )}
    </ExamPage>
  );
}

function CheckRow({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2.5 text-sm text-fg">
      {ok ? <CheckCircle2 className="h-5 w-5 shrink-0 fill-success text-surface" aria-label="Done" /> : <CircleX className="h-5 w-5 shrink-0 text-danger" aria-label="Not done" />}
      {children}
    </li>
  );
}

/** Checklist · audience · schedule. Once published it shows what went out and what's next. */
function PublishCard({ view }: { view: ResultsView }) {
  const examId = view.exam.id;
  const publish = usePublishResults();
  const send = useSendReportCards();
  const [audience, setAudience] = useState({ students: true, parents: true });
  const [hold, setHold] = useState(false);
  const [when, setWhen] = useState<"now" | "schedule">("now");
  const [date, setDate] = useState(examService.today());
  const [confirm, setConfirm] = useState(false);
  const c = view.checklist;
  const published = view.published;
  const marksOk = published || (c.marksApproved.total > 0 && c.marksApproved.done === c.marksApproved.total);
  const reopened = published ? c.marksApproved.total - c.marksApproved.done : 0;
  const link = "flex items-center gap-1.5 rounded-sm hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60";

  const sendCards = () => {
    const ids = view.rows.map((r) => r.studentId);
    send.mutate({ examId, studentIds: ids }, { onSuccess: (n) => toast.success(`Report cards sent to ${n ?? 0} families of this class.`), onError: (e) => toast.error(errorText(e)) });
  };

  return (
    <Card id="publish" title="Publish" icon={Rocket} className="h-full">
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.05fr)]">
        <ul className="space-y-3" aria-label="Before publishing">
          <CheckRow ok={marksOk}>
            <Link to={`/exams/${examId}/marks`} className={link}>
              {published ? "Marks approved" : `Marks approved (${c.marksApproved.done}/${c.marksApproved.total})`}
            </Link>
          </CheckRow>
          <CheckRow ok={c.calculated}>Results calculated</CheckRow>
          <CheckRow ok={c.calculated}>
            <Link to={`/exams/${examId}/report-cards`} className={link}>
              Report cards generated <ExternalLink className="h-3.5 w-3.5 text-info" aria-hidden />
            </Link>
          </CheckRow>
          {reopened > 0 && (
            <li className="text-xs text-fg-muted">
              {reopened} sheets are being re-checked; published results stay as they are.
            </li>
          )}
        </ul>

        <div className="space-y-3 border-border md:border-l md:pl-4">
          <p className="text-sm font-semibold text-fg">Audience</p>
          <div className="flex flex-wrap gap-1.5">
            {(["students", "parents"] as const).map((k) => (
              <label key={k} className={cn("flex items-center gap-1.5 rounded-pill px-2.5 py-1.5 text-body text-fg", audience[k] ? "bg-success-soft" : "bg-surface-muted", published ? "cursor-default" : "cursor-pointer")}>
                <Checkbox className="h-4 w-4 rounded-pill" checked={audience[k]} disabled={published} onCheckedChange={(v) => setAudience((a) => ({ ...a, [k]: Boolean(v) }))} />
                {k === "students" ? "Students" : "Parents"}
              </label>
            ))}
          </div>
          <label className="flex items-start justify-between gap-2 text-sm text-fg">
            <span>
              Hold results for students with unpaid fees
              {published && view.withheld > 0 && <span className="block text-xs text-fg-muted">{view.withheld} held</span>}
            </span>
            <Switch checked={published ? view.withheld > 0 : hold} disabled={published} onCheckedChange={setHold} aria-label="Hold results for students with unpaid fees" />
          </label>
        </div>

        <div className="flex flex-col gap-2.5 border-border md:border-l md:pl-4">
          <p className="text-sm font-semibold text-fg">Schedule</p>
          {published ? (
            <>
              <p className="flex items-center gap-2 text-sm text-fg" aria-live="polite">
                <CheckCircle2 className="h-5 w-5 fill-success text-surface" aria-hidden />
                Published {view.exam.resultsPublishedAt ? formatStamp(view.exam.resultsPublishedAt) : ""}
              </p>
              <Button permission="exams.approve" className="mt-auto w-full" size="lg" shape="pill" loading={send.isPending} onClick={sendCards}>
                <Send aria-hidden />
                Send Report Cards
              </Button>
            </>
          ) : (
            <>
              <div role="radiogroup" aria-label="When to publish" className="space-y-1.5">
                {(["now", "schedule"] as const).map((v) => (
                  <label key={v} className="flex cursor-pointer items-center gap-2 text-sm text-fg">
                    <input type="radio" name="publish-when" className="h-4 w-4 accent-primary" checked={when === v} onChange={() => setWhen(v)} />
                    {v === "now" ? "Publish now" : "Schedule"}
                    {v === "schedule" && <CalendarDays className="ml-auto h-4 w-4 text-fg-muted" aria-hidden />}
                  </label>
                ))}
              </div>
              {when === "schedule" && <DateInput aria-label="Publish on" value={date} min={examService.today()} onChange={(e) => setDate(e.target.value)} />}
              {view.scheduledFor && <p className="text-xs text-fg-muted">Scheduled for {formatStamp(view.scheduledFor)}</p>}
              <Button permission="exams.approve" className="mt-auto w-full" size="lg" shape="pill" disabled={!marksOk} loading={publish.isPending} onClick={() => setConfirm(true)}>
                <Send aria-hidden />
                {when === "now" ? "Publish Results" : "Schedule"}
              </Button>
              {!marksOk && <p className="text-xs text-fg-muted">Approve every marks sheet first.</p>}
            </>
          )}
        </div>
      </div>
      <PublishResultsDialog
        open={confirm}
        onOpenChange={setConfirm}
        examName={view.exam.name}
        students={view.overview.students}
        scheduleFor={when === "schedule" ? date : null}
        onPublish={async () => {
          try {
            return await publish.mutateAsync({ examId, ...audience, holdUnpaid: hold, scheduleFor: when === "schedule" ? `${date}T16:00:00.000Z` : null });
          } catch (e) {
            toast.error(errorText(e));
            throw e;
          }
        }}
      />
    </Card>
  );
}

function StudentView({ examId, studentId, onPick, onBack }: { examId: string; studentId: string; onPick: (id: string) => void; onBack: () => void }) {
  const [q, setQ] = useState("");
  const search = useStudentSearch(q);
  const result = useStudentResult(examId, studentId);
  const r = result.data?.result;
  return (
    <div className="grid gap-grid xl:grid-cols-[20rem_minmax(0,1fr)]">
      <Card title="Find a student" icon={UsersRound}>
        <SearchField value={q} onChange={setQ} placeholder="Name…" label="Search students" />
        {q.trim().length < 2 && <p className="mt-3 text-xs text-fg-muted">Type two letters of a name, or click View in By Class.</p>}
        {q.trim().length >= 2 && search.data?.length === 0 && <p className="mt-3 text-xs text-fg-muted">No student called “{q}”.</p>}
        <ul className="mt-3 divide-y divide-border">
          {(search.data ?? []).map((s) => (
            <li key={s.id}>
              <button type="button" onClick={() => onPick(s.id)} className={cn("flex w-full items-center gap-2 rounded-control px-1 py-2 text-left hover:bg-surface-muted", s.id === studentId && "bg-primary-soft")}>
                <PersonAvatar name={s.name} src={s.photoUrl} size="xs" />
                <span className="flex-1 truncate text-sm text-fg">{s.name}</span>
                <span className="text-xs text-fg-muted">{s.sectionShort}</span>
              </button>
            </li>
          ))}
        </ul>
        <Button variant="ghost" size="sm" className="mt-2" onClick={onBack}>
          <ArrowLeft aria-hidden />
          Back to classes
        </Button>
      </Card>
      {!studentId ? (
        <Card className="p-card">
          <EmptyState icon={GraduationCap} title="Search for a student" description="Their subject results, rank and how they compare with earlier exams." />
        </Card>
      ) : result.isPending ? (
        <Skeleton className="h-96 rounded-card" />
      ) : !r ? (
        <Card className="p-card">
          <EmptyState icon={GraduationCap} title="No result" description="This student has no result in this exam." />
        </Card>
      ) : (
        <Card
          title={
            <span className="flex items-center gap-3">
              <PersonAvatar name={r.name} src={r.photoUrl} size="md" />
              {r.name}
            </span>
          }
          subtitle={`Class ${r.sectionShort} · Roll ${r.roll} · Rank ${r.rank ?? "—"}`}
          actions={<Button asChild size="sm" variant="outline" shape="pill"><Link to={`/students/${r.studentId}?tab=results`}>Profile</Link></Button>}
        >
          <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[24rem] text-sm">
                <caption className="sr-only">Subject results</caption>
                <thead className="text-xs text-fg-muted">
                  <tr>
                    <th scope="col" className="py-2 text-left">Subject</th>
                    <th scope="col">Theory</th>
                    <th scope="col">Practical</th>
                    <th scope="col">Total</th>
                    <th scope="col">Grade</th>
                  </tr>
                </thead>
                <tbody>
                  {r.subjects.map((s) => (
                    <tr key={s.subjectId} className="border-t border-border text-center">
                      <th scope="row" className="py-2 text-left font-medium text-fg">{result.data?.subjects.find((x) => x.id === s.subjectId)?.name}</th>
                      <td className="tabular">{s.absent ? "AB" : (s.theory ?? "—")}</td>
                      <td className="tabular">{s.practical ?? "—"}</td>
                      <td className="tabular">{s.total}/{s.full}</td>
                      <td><GradeChip grade={s.absent ? "AB" : s.grade} tone={gradeTone(s.grade)} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="space-y-3">
              <div className="flex gap-6">
                <div>
                  <p className="text-xs text-fg-muted">Total</p>
                  <p className="text-2xl font-semibold tabular text-fg">{r.percentage}%</p>
                </div>
                <div>
                  <p className="text-xs text-fg-muted">GPA</p>
                  <p className="text-2xl font-semibold tabular text-fg">{r.gpa?.toFixed(2) ?? "—"}</p>
                </div>
                <div>
                  <p className="text-xs text-fg-muted">Result</p>
                  <StatusChip tone={r.result === "pass" ? "success" : r.result === "withheld" ? "warning" : "danger"} size="md">{r.result === "pass" ? "Pass" : r.result === "withheld" ? "Withheld" : "Fail"}</StatusChip>
                </div>
              </div>
              <PillBarChart title="Percentage in each exam" data={(result.data?.history ?? []).map((h) => ({ label: h.examName.replace(" Terminal", ""), fullLabel: h.examName, value: h.percentage }))} height={120} max={100} formatValue={(v) => `${v}%`} />
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
