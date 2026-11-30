import { useMemo, useState } from "react";
import { ArrowRight, CalendarDays, Check, ClipboardList, Copy, PieChart, Plus, Settings2 } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { usePermissions } from "@/components/access/useAccess";
import { Can } from "@/components/access/Can";
import { DonutChart } from "@/components/charts/DonutChart";
import { ExamCard } from "@/components/exams/ExamCard";
import { EXAM_STATUS, formatRange, weightStyle } from "@/components/exams/meta";
import { ExamPage } from "@/components/exams/ExamPage";
import { AvatarGroup } from "@/components/ui/avatar-group";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { SearchField } from "@/components/ui/FilterBar";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import {
  useArchiveExam,
  useArchivedExams,
  useCopyFromLastYear,
  useDeleteExam,
  useDuplicateExam,
  useExamLifecycle,
  useExamList,
  useExamReference,
  useExamWeights,
  useSetupRows,
} from "@/hooks/exams/useExams";
import { useUrlState } from "@/hooks/useUrlState";
import { cn } from "@/lib/utils";
import type { ExamStatus, ExamSummary, SetupRow } from "@/types/exam";

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Couldn't do that. Please try again.");

/** Exams › All Exams (design image 2). */
export function ExamsListPage() {
  const navigate = useNavigate();
  const [url, setUrl] = useUrlState({ tab: "terminal", session: "", status: "", class: "", q: "", exam: "" });
  const tab = url.tab === "archived" ? "archived" : url.tab === "class-tests" ? "class-tests" : "terminal";
  const ref = useExamReference();
  const list = useExamList({ tab: tab === "archived" ? "archived" : "terminal", sessionId: url.session || undefined, status: (url.status || "") as ExamStatus | "", classId: url.class || undefined, q: url.q || undefined });
  const [copyOpen, setCopyOpen] = useState(false);
  const { meets, check } = usePermissions();
  const mayManage = meets({ permission: "exams.edit", level: "school" });
  const mayDelete = check("exams.delete");
  const [confirm, setConfirm] = useState<{ kind: "archive" | "delete"; exam: ExamSummary } | null>(null);
  const duplicate = useDuplicateExam();
  const archive = useArchiveExam();
  const remove = useDeleteExam();

  const current = list.data?.find((e) => e.isCurrent) ?? list.data?.find((e) => e.exam.status !== "draft") ?? list.data?.[0];
  const selectedId = url.exam || current?.exam.id || "";
  const currentSession = ref.data?.sessions.find((x) => x.current)?.id ?? "";
  const filtered = Boolean(url.session || url.status || url.class || url.q);
  const clearFilters = () => setUrl({ session: "", status: "", class: "", q: "" });

  const onDuplicate = (e: ExamSummary) =>
    duplicate.mutate(e.exam.id, {
      onSuccess: (d) => {
        toast.success(`${e.exam.name} duplicated as a draft.`);
        if (d?.id) navigate(`/exams/${d.id}/setup`);
      },
      onError: (err) => toast.error(errorText(err)),
    });

  return (
    <ExamPage
      title="Exams"
      description="Plan and control every terminal exam in this session."
      crumbs={[{ label: "All Exams" }]}
      actions={
        <>
          <Can permission="exams.edit" level="school">
            <Button variant="outline" size="lg" shape="pill" onClick={() => setCopyOpen(true)}>
              <Copy aria-hidden />
              Copy from last year
            </Button>
          </Can>
          <Can permission="exams.edit" level="school">
            <Button asChild size="lg" shape="pill">
              <Link to="/exams/new">
                <Plus aria-hidden />
                Create Exam
              </Link>
            </Button>
          </Can>
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-3">
        <SegmentedControl
          ariaLabel="Exam type"
          variant="pills"
          size="md"
          value={tab}
          onChange={(v) => setUrl({ tab: v === "terminal" ? "" : v, exam: "" })}
          options={[
            { value: "terminal", label: "Terminal Exams" },
            { value: "class-tests", label: "Class Tests" },
            { value: "archived", label: "Archived" },
          ]}
        />
        {tab !== "class-tests" && (
          <>
            {/* Archived exams come from past sessions, so the session filter is for the terminal tab. */}
            {tab === "terminal" && (
              <PremiumSelect
                aria-label="Session"
                size="pill"
                icon={CalendarDays}
                className="w-48"
                value={url.session || currentSession}
                onChange={(v) => setUrl({ session: v === currentSession ? "" : v, exam: "" })}
                options={(ref.data?.sessions ?? []).map((x) => ({ value: x.id, label: `Session ${x.name}` }))}
              />
            )}
            <PremiumSelect
              aria-label="Status"
              size="pill"
              className="w-36"
              value={url.status}
              onChange={(v) => setUrl({ status: v, exam: "" })}
              options={[{ value: "", label: "Status (All)" }, ...(Object.keys(EXAM_STATUS) as ExamStatus[]).filter((x) => x !== "archived").map((x) => ({ value: x, label: EXAM_STATUS[x].label }))]}
            />
            <PremiumSelect
              aria-label="Class"
              size="pill"
              className="w-40"
              value={url.class}
              onChange={(v) => setUrl({ class: v, exam: "" })}
              options={[{ value: "", label: "Classes (All)" }, ...(ref.data?.classes ?? []).map((c) => ({ value: c.id, label: c.name }))]}
            />
            {filtered && (
              <Button variant="ghost" size="sm" shape="pill" onClick={clearFilters}>
                Clear filters
              </Button>
            )}
            <SearchField value={url.q} onChange={(q) => setUrl({ q })} placeholder="Search exams…" label="Search exams" className="w-full sm:ml-auto sm:w-auto sm:min-w-[11rem] sm:max-w-64 sm:flex-1" />
          </>
        )}
      </div>

      {tab === "class-tests" ? (
        <Card className="p-card">
          <EmptyState
            icon={ClipboardList}
            title="Class tests"
            description="Weekly and monthly tests have their own page: the test calendar, approvals, the test policy and compliance by teacher."
            action={
              <Button asChild shape="pill">
                <Link to="/exams/class-tests">
                  Open Class Tests <ArrowRight aria-hidden />
                </Link>
              </Button>
            }
          />
        </Card>
      ) : list.isPending ? (
        <div className="grid gap-grid md:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-64 rounded-card" />)}</div>
      ) : list.isError ? (
        <Card className="p-card">
          <ErrorState onRetry={() => void list.refetch()} />
        </Card>
      ) : !list.data?.length ? (
        <Card className="p-card">
          <EmptyState
            icon={ClipboardList}
            title={tab === "archived" ? "No archived exams" : "No exams match"}
            description={tab === "archived" ? "Exams from past sessions appear here." : "Change the filters, or create your first exam."}
            action={
              filtered ? (
                <Button variant="outline" shape="pill" onClick={clearFilters}>
                  Clear filters
                </Button>
              ) : tab === "terminal" ? (
                <Can permission="exams.edit" level="school">
                  <Button asChild shape="pill">
                    <Link to="/exams/new">Create your first exam</Link>
                  </Button>
                </Can>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <Stagger className="space-y-grid">
          <div className="grid gap-grid md:grid-cols-2 xl:grid-cols-3">
            {list.data.map((e) => (
              <StaggerItem key={e.exam.id}>
                <CardWithLifecycle
                  summary={e}
                  onEdit={mayManage && e.exam.status !== "archived" ? () => navigate(`/exams/${e.exam.id}/setup`) : undefined}
                  onDuplicate={mayManage ? () => onDuplicate(e) : undefined}
                  onArchive={mayDelete && e.exam.status !== "archived" && e.exam.status !== "in-progress" ? () => setConfirm({ kind: "archive", exam: e }) : undefined}
                  onDelete={mayDelete && e.exam.status !== "archived" ? () => setConfirm({ kind: "delete", exam: e }) : undefined}
                />
              </StaggerItem>
            ))}
          </div>
          {tab === "terminal" && selectedId && (
            <div className="grid gap-grid min-[1360px]:grid-cols-[minmax(0,12fr)_minmax(0,5fr)]">
              <StaggerItem className="min-w-0">
                <SubjectSetupCard examId={selectedId} exams={list.data} onExamChange={(id) => setUrl({ exam: id })} />
              </StaggerItem>
              <StaggerItem className="min-w-0">
                <WeightageCard />
              </StaggerItem>
            </div>
          )}
        </Stagger>
      )}

      <CopyFromLastYearDialog open={copyOpen} onOpenChange={setCopyOpen} />
      <ConfirmDialog
        open={Boolean(confirm)}
        onOpenChange={(o) => !o && setConfirm(null)}
        variant={confirm?.kind === "delete" ? "danger" : "default"}
        title={confirm?.kind === "delete" ? `Delete ${confirm.exam.exam.name}?` : `Archive ${confirm?.exam.exam.name ?? ""}?`}
        description={confirm?.kind === "delete" ? "Its setup, papers and routine are removed. Exams with marks can only be archived." : "It moves to Archived and can still be copied next year."}
        confirmLabel={confirm?.kind === "delete" ? "Delete" : "Archive"}
        loading={archive.isPending || remove.isPending}
        onConfirm={() => {
          if (!confirm) return;
          const m = confirm.kind === "delete" ? remove : archive;
          m.mutate(confirm.exam.exam.id, {
            onSuccess: () => toast.success(`${confirm.exam.exam.name} ${confirm.kind === "delete" ? "deleted" : "archived"}.`),
            onError: (err) => toast.error(errorText(err)),
            onSettled: () => setConfirm(null),
          });
        }}
      />
    </ExamPage>
  );
}

function CardWithLifecycle(props: Omit<Parameters<typeof ExamCard>[0], "stages">) {
  const stages = useExamLifecycle(props.summary.exam.id);
  return <ExamCard {...props} stages={stages.data} />;
}

/* ── Subject setup ────────────────────────────────────────────────────── */

/** Rows shown before "Show all classes" (the senior classes). */
const SETUP_PREVIEW = 6;

function SubjectSetupCard({ examId, exams, onExamChange }: { examId: string; exams: ExamSummary[]; onExamChange: (id: string) => void }) {
  const navigate = useNavigate();
  const rows = useSetupRows(examId);
  const [all, setAll] = useState(false);
  const exam = exams.find((e) => e.exam.id === examId)?.exam;
  const data = rows.data ?? [];
  const columns: DataTableColumn<SetupRow>[] = useMemo(
    () => [
      { key: "class", header: "Class", render: (r) => <span className="font-medium text-fg">{r.className}</span>, sortValue: (r) => r.grade },
      { key: "subjects", header: "Subjects", align: "center", hideOnMobile: true, render: (r) => <span className="tabular">{r.subjects}</span> },
      {
        key: "fm",
        header: (
          <span className="block leading-tight">
            <span className="hidden md:inline">Full </span>Marks
            <span className="hidden md:block">(Theory / Practical)</span>
          </span>
        ),
        align: "center",
        render: (r) => <span className="tabular">{r.theoryFM} / {r.practicalFM}</span>,
      },
      { key: "pass", header: "Pass Marks", align: "center", hideOnMobile: true, render: (r) => <span className="tabular">{r.passTheory}</span> },
      {
        key: "setters",
        header: "Paper Setter",
        align: "center",
        hideOnMobile: true,
        render: (r) => (r.setters.length ? <AvatarGroup size="xs" maxVisible={3} className="justify-center" items={r.setters.map((t) => ({ id: t.id, name: t.name, imageUrl: t.photoUrl ?? undefined }))} /> : <span className="text-fg-muted">—</span>),
      },
      {
        key: "papers",
        header: "Paper Status",
        width: "md:w-40",
        render: (r) => (
          <span className="block" title={`${r.papers.ready} of ${r.papers.total} papers ready`}>
            <ProgressBar value={r.papers.ready} max={Math.max(1, r.papers.total)} size="sm" label={`${r.className}: ${r.papers.ready} of ${r.papers.total} papers ready`} />
          </span>
        ),
      },
      {
        key: "routine",
        header: "Routine",
        align: "center",
        render: (r) => (r.routine ? <Check className="mx-auto h-4 w-4 text-success" aria-label="Routine published" /> : <span className="text-fg-muted" aria-label="No routine yet">—</span>),
      },
    ],
    [],
  );
  return (
    <Card
      title={`${exam?.name.replace(" Exam", "") ?? "Exam"} · Subject Setup`}
      wrapHeader
      icon={Settings2}
      className="h-full"
      actions={
        <PremiumSelect
          aria-label="Exam"
          size="pill"
          className="w-44"
          value={examId}
          onChange={onExamChange}
          options={exams.filter((e) => e.exam.status !== "draft").map((e) => ({ value: e.exam.id, label: e.exam.name.replace(" Exam", "") }))}
        />
      }
    >
      <DataTable
        caption={`Subject setup by class${exam ? `, ${formatRange(exam.startDate, exam.endDate, true)}` : ""}`}
        columns={columns}
        rows={all ? data : data.slice(-SETUP_PREVIEW)}
        loading={rows.isPending}
        skeletonRows={SETUP_PREVIEW}
        rowKey={(r) => r.classId}
        onRowClick={(r) => navigate(`/exams/${examId}/setup?step=1&class=${r.classId}`)}
        rowLabel={(r) => `Edit ${r.className} setup`}
        density="tight"
        ruled
        minWidth="min-w-0 md:min-w-[34rem]"
        empty={{ title: "No classes set up yet", icon: Settings2 }}
      />
      {data.length > SETUP_PREVIEW && (
        <Button variant="link" size="xs" className="mt-1" aria-expanded={all} onClick={() => setAll((v) => !v)}>
          {all ? "Show fewer classes" : `+ Show all ${data.length} classes`}
        </Button>
      )}
    </Card>
  );
}

/* ── Weightage ────────────────────────────────────────────────────────── */

function WeightageCard() {
  const weights = useExamWeights();
  const data = weights.data ?? [];
  const total = data.reduce((n, w) => n + w.pct, 0);
  return (
    <Card title="Exam Weightage" icon={PieChart} className="h-full" bodyClassName="flex flex-col">
      {weights.isPending ? (
        <Skeleton className="h-56 rounded-tile" />
      ) : (
        <>
          <div className="flex flex-1 flex-wrap items-center justify-center gap-3">
            <div className="w-36 shrink-0">
              <DonutChart bare title="Share of the final result" height={144} data={data.map((w, i) => ({ label: w.label, value: w.pct, color: weightStyle(i).color }))} center={{ value: `${total}%`, label: "Final Result" }} valueFormatter={(v) => `${v}%`} />
            </div>
            <ul className="min-w-32 flex-1 space-y-3 text-xs">
              {data.map((w, i) => (
                <li key={w.id} className="flex items-center gap-2">
                  <span aria-hidden className={cn("h-2.5 w-2.5 shrink-0 rounded-pill", weightStyle(i).dot)} />
                  <span className="flex-1 text-fg">{w.label}</span>
                  <span className={cn("font-semibold tabular", total !== 100 ? "text-danger" : "text-fg")}>{w.pct}%</span>
                </li>
              ))}
            </ul>
          </div>
          <Button asChild variant="outline-primary" shape="pill" className="mt-3 w-full">
            <Link to="/exams/grading?section=calculation">
              Edit in Grading <ArrowRight aria-hidden />
            </Link>
          </Button>
        </>
      )}
    </Card>
  );
}

/* ── Copy from last year ──────────────────────────────────────────────── */

function CopyFromLastYearDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const navigate = useNavigate();
  const archived = useArchivedExams(open);
  const copy = useCopyFromLastYear();
  const [pick, setPick] = useState("");
  const options = archived.data ?? [];
  const chosen = pick || options[0]?.id || "";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md bg-surface">
        <DialogHeader>
          <DialogTitle>Copy from last year</DialogTitle>
          <DialogDescription>Classes, subjects, marks and rules are copied; dates move to the same weekdays this session. You review it before anything is created.</DialogDescription>
        </DialogHeader>
        {archived.isPending ? (
          <Skeleton className="h-32 rounded-tile" />
        ) : options.length === 0 ? (
          <p className="text-sm text-fg-muted">There are no exams from last session to copy.</p>
        ) : (
          <div role="radiogroup" aria-label="Exam to copy" className="space-y-2">
            {options.map((e) => (
              <button
                key={e.id}
                type="button"
                role="radio"
                aria-checked={chosen === e.id}
                onClick={() => setPick(e.id)}
                className={cn(
                  "flex w-full items-center justify-between rounded-tile border px-4 py-3 text-left transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                  chosen === e.id ? "border-primary bg-primary-soft" : "border-border hover:bg-surface-muted",
                )}
              >
                <span className="text-sm font-medium text-fg">{e.name}</span>
                <span className="text-xs text-fg-muted">{formatRange(e.startDate, e.endDate, true)}</span>
              </button>
            ))}
          </div>
        )}
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={!chosen}
            loading={copy.isPending}
            onClick={() =>
              copy.mutate(chosen, {
                onSuccess: (d) => {
                  onOpenChange(false);
                  toast.success("Copied as a draft — review and create it.");
                  if (d?.id) navigate(`/exams/${d.id}/setup?step=1`);
                },
                onError: (err) => toast.error(errorText(err)),
              })
            }
          >
            Copy
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
