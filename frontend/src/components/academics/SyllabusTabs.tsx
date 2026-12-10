/** The two tabs of one class and subject (chapters, progress) and the school-wide view. */
import { useEffect, useState } from "react";
import { BellRing, ChevronDown, Copy, FileUp, Plus } from "lucide-react";
import { toast } from "sonner";

import { ChapterList } from "@/components/academics/ChapterList";
import { ActionDialog, CellPick, PreviewList, TeacherName } from "@/components/academics/shared";
import { report } from "@/components/academics/state";
import { SyllabusProgressBar, SyllabusStateChip } from "@/components/academics/SyllabusProgressBar";
import { HeatmapGrid } from "@/components/charts/HeatmapGrid";
import type { HeatTone } from "@/components/charts/heat";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { EmptyState } from "@/components/ui/EmptyState";
import { FileDropzone } from "@/components/ui/FileDropzone";
import { KpiCard } from "@/components/ui/KpiCard";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { useAcademicsWrite, useChapterImportPreview, useSyllabusMatrix } from "@/hooks/academics";
import { useFormat } from "@/hooks/useFormat";
import { SYLLABUS_STATE_LABEL } from "@/lib/academics/syllabus";
import { parseImportFile } from "@/lib/studentImport";
import { cn } from "@/lib/utils";
import { academicsSyllabusService, type ChapterImportRow, type ChapterInput } from "@/services/academicsLearningService";
import type { ProgressStatus, SyllabusChapter, SyllabusState } from "@/types/academics";

export type Syllabus = NonNullable<Awaited<ReturnType<typeof academicsSyllabusService.getSyllabus>>>;

/* ── Chapters ─────────────────────────────────────────────────────────── */

function ImportDialog({ open, classId, subjectId, onClose }: { open: boolean; classId: string; subjectId: string; onClose: () => void }) {
  const [rows, setRows] = useState<ChapterImportRow[] | null>(null);
  useEffect(() => setRows(null), [open]);
  const preview = useChapterImportPreview(classId, subjectId, rows);
  const run = useAcademicsWrite(() => academicsSyllabusService.importChapters(classId, subjectId, rows!));
  const read = async (files: File[]) => {
    try {
      const table = await parseImportFile(files[0]);
      const body = /unit/i.test(table[0]?.[0] ?? "") ? table.slice(1) : table;
      const cell = (r: string[], i: number) => String(r[i] ?? "");
      setRows(body.map((r) => ({ unit: cell(r, 0), title: cell(r, 1), topics: cell(r, 2), periods: cell(r, 3), term: cell(r, 4), month: cell(r, 5), weightage: cell(r, 6) })));
    } catch {
      toast.error("Couldn't read that file.");
    }
  };
  const submit = async () => {
    const done = await report(run.mutateAsync(undefined), (n) => `${n} chapters imported`);
    if (done !== undefined) onClose();
  };
  const data = preview.data;
  return (
    <ActionDialog open={open} onClose={onClose} title="Import chapters" description="Columns in order: unit, title, topics (separated by ;), periods, term (1, 2…), month (2025-07), weightage." confirm="Import" onConfirm={() => void submit()} disabled={!data?.chapters.length} busy={run.isPending}>
      <FileDropzone accept=".csv,.xlsx" maxBytes={2_000_000} onFiles={(f) => void read(f)} onError={(m) => toast.error(m)} compact />
      {rows && data && (
        <>
          {data.problems.length > 0 && (
            <Callout tone="warning" title={`${data.problems.length} rows will be skipped`}>
              {data.problems.slice(0, 4).map((p) => (
                <p key={p}>{p}</p>
              ))}
            </Callout>
          )}
          <PreviewList empty="No rows can be imported." items={data.chapters.map((c) => ({ id: c.title, content: <span className="flex justify-between gap-3"><span className="truncate">{c.title}</span><span className="text-fg-muted">{c.unit}</span></span> }))} />
        </>
      )}
    </ActionDialog>
  );
}

export function ChaptersTab({ classId, subjectId, data, term, canEdit }: { classId: string; subjectId: string; data: Syllabus; term: number | null; canEdit: boolean }) {
  const format = useFormat();
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [removing, setRemoving] = useState<SyllabusChapter | null>(null);
  const save = useAcademicsWrite(academicsSyllabusService.saveChapter);
  const remove = useAcademicsWrite(academicsSyllabusService.removeChapter);
  const reorder = useAcademicsWrite((ids: string[]) => academicsSyllabusService.reorderChapters(classId, subjectId, ids));
  const copy = useAcademicsWrite(() => academicsSyllabusService.copyChaptersFromLastYear(classId, subjectId));
  const shown = term === null ? data.chapters : data.chapters.filter((c) => c.term === term);
  const complete = data.weightTotal === 100;
  const blank: ChapterInput = { classId, subjectId, unit: "", title: "", topics: [], periodsPlanned: 8, term: term ?? data.currentTerm, targetMonth: data.chapters[data.chapters.length - 1]?.targetMonth ?? new Date().toISOString().slice(0, 7), weightagePercent: Math.max(0, 100 - data.weightTotal) };

  return (
    <Card
      title="Chapters"
      subtitle={`${format.number(data.chapters.length)} chapters · ${format.number(data.chapters.reduce((n, c) => n + c.periodsPlanned, 0))} periods planned`}
      wrapHeader
      actions={
        <>
          {data.chapters.length > 0 && (
            <StatusChip tone={complete ? "success" : "warning"} dot>
              Weightage {format.percent(data.weightTotal, 0)}
              {complete ? "" : ": must be 100%"}
            </StatusChip>
          )}
          {canEdit && (
            <>
              <Button size="sm" variant="outline" onClick={() => setImporting(true)}>
                <FileUp aria-hidden /> Import
              </Button>
              <Button size="sm" variant="outline" disabled={copy.isPending} onClick={() => void report(copy.mutateAsync(undefined), (r) => (r.added ? `${r.added} chapters copied from ${r.year}` : `Nothing new to copy from ${r.year}`))}>
                <Copy aria-hidden /> Copy from last year
              </Button>
              <Button size="sm" onClick={() => setAdding(true)}>
                <Plus aria-hidden /> Chapter
              </Button>
            </>
          )}
        </>
      }
    >
      <p className="mb-3 text-sm text-fg-muted">Used by exam blueprints: marks are shared between units by their weightage.</p>
      {!data.chapters.length && !adding ? (
        <EmptyState title="No chapters yet" description={canEdit ? "Add them one by one, import a file or copy last year's." : "The syllabus hasn't been entered."} compact />
      ) : (
        <>
          {term !== null && !shown.length && <p className="text-sm text-fg-muted">No chapters in this term.</p>}
          <ChapterList
            chapters={shown}
            allChapters={data.chapters}
            terms={data.terms}
            canEdit={canEdit}
            canReorder={term === null}
            adding={adding}
            blank={blank}
            onAddDone={() => setAdding(false)}
            onSave={async (input) => (await report(save.mutateAsync(input), "Chapter saved")) !== undefined}
            onRemove={setRemoving}
            onReorder={(ids) => void report(reorder.mutateAsync(ids).then(() => true), "Chapter order saved")}
          />
        </>
      )}
      <ImportDialog open={importing} classId={classId} subjectId={subjectId} onClose={() => setImporting(false)} />
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(next) => !next && setRemoving(null)}
        title={`Remove "${removing?.title ?? ""}"?`}
        description="It leaves this year's plan. Progress already recorded is kept in history."
        confirmLabel="Remove chapter"
        variant="danger"
        onConfirm={() => {
          if (removing) void report(remove.mutateAsync(removing.id).then(() => true), "Chapter removed");
          setRemoving(null);
        }}
      />
    </Card>
  );
}

/* ── Progress ─────────────────────────────────────────────────────────── */

const STATUS: { value: ProgressStatus; label: string }[] = [
  { value: "not-started", label: "Not started" },
  { value: "in-progress", label: "In progress" },
  { value: "completed", label: "Completed" },
];

export function ProgressTab({ subjectId, data, term, canRemind, initialSection }: { subjectId: string; data: Syllabus; term: number | null; canRemind: boolean; initialSection?: string }) {
  const format = useFormat();
  const [open, setOpen] = useState(initialSection ?? "");
  const [onlyBehind, setOnlyBehind] = useState(false);
  useEffect(() => setOpen(initialSection ?? ""), [initialSection]);
  const set = useAcademicsWrite((i: { sectionId: string; chapterId: string; status: ProgressStatus }) => academicsSyllabusService.setProgress(i.sectionId, subjectId, [i.chapterId], i.status));
  const remind = useAcademicsWrite((sectionId: string) => academicsSyllabusService.remindTeacher(sectionId, subjectId));

  const tracked = data.sections.filter((s) => s.progress);
  if (!tracked.length) return <Card className="p-card"><EmptyState title="No progress to show" description={data.chapters.length ? "This class has no sections with a timetable." : "Add chapters first."} compact /></Card>;

  const wanted = term ?? data.currentTerm;
  const termChapters = data.chapters.filter((c) => c.term === wanted);
  const average = Math.round(tracked.reduce((n, s) => n + s.progress!.actual, 0) / tracked.length);
  const behind = tracked.filter((s) => s.progress!.state === "behind");
  const remaining = tracked.reduce((n, s) => n + termChapters.filter((c) => s.statuses[c.id] !== "completed").length, 0);
  const rows = onlyBehind ? behind : data.sections;
  const shown = term === null ? data.chapters : termChapters;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <KpiCard label="Average completion" value={average} format={(n) => format.percent(n, 0)} />
        <KpiCard label="Sections behind" value={behind.length} tone={behind.length ? "warning" : undefined} arrow={behind.length ? { label: onlyBehind ? "Show all sections" : "Show only sections behind", onClick: () => setOnlyBehind((v) => !v) } : undefined} />
        <KpiCard label={`Chapters left in ${data.terms[wanted]?.name ?? "this term"}`} value={remaining} wrapLabel footer="Across the sections shown" />
      </div>
      <Card title="Sections" subtitle="The mark on each bar is where the plan expects the class to be today.">
        <ul className="divide-y divide-border" aria-live="polite">
          {rows.map((s) => {
            const expanded = open === s.section.id;
            return (
              <li key={s.section.id} className="py-3">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 xl:grid xl:grid-cols-[13rem_minmax(0,1fr)_6.5rem_13rem_9.5rem]">
                  <button type="button" aria-expanded={expanded} onClick={() => setOpen(expanded ? "" : s.section.id)} className="flex min-w-[13rem] items-center gap-2 rounded-control text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50">
                    <ChevronDown className={cn("h-4 w-4 shrink-0 text-fg-muted transition-transform duration-fast", !expanded && "-rotate-90")} aria-hidden />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-fg">{s.section.title}</span>
                      <span className="block text-xs text-fg-muted">
                        <TeacherName teacher={s.teacher} />
                      </span>
                    </span>
                  </button>
                  {s.progress ? (
                    <>
                      <SyllabusProgressBar actual={s.progress.actual} expected={s.progress.expected} state={s.progress.state} label={s.section.title} className="min-w-[14rem] flex-1" />
                      <SyllabusStateChip state={s.progress.state} />
                      <span className="text-xs tabular text-fg-muted">
                        {format.number(s.progress.done)} of {format.number(s.progress.total)} chapters
                        {s.progress.lastUpdated ? ` · updated ${format.date(s.progress.lastUpdated, { style: "dayMonth" })}` : " · not updated yet"}
                      </span>
                    </>
                  ) : (
                    <span className="text-sm text-fg-muted xl:col-span-3">No chapters</span>
                  )}
                  {canRemind && s.teacher && (
                    <Button size="sm" variant="ghost" disabled={remind.isPending} onClick={() => void report(remind.mutateAsync(s.section.id), (name) => `Reminder sent to ${name}`)}>
                      <BellRing aria-hidden /> Remind teacher
                    </Button>
                  )}
                </div>
                {expanded && (
                  <ul className="mt-2 rounded-tile bg-surface-muted/60 px-3 py-1" aria-label={`Chapters of ${s.section.title}`}>
                    {shown.map((c) => {
                      const status = s.statuses[c.id] ?? "not-started";
                      const text = STATUS.find((x) => x.value === status)!.label;
                      return (
                        <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-sm">
                          <span className="text-fg">
                            {format.number(c.number)}. {c.title}
                          </span>
                          <CellPick
                            label={`Status of ${c.title} in ${s.section.title}`}
                            value={status}
                            disabled={!s.canUpdate}
                            text={
                              <StatusChip tone={status === "completed" ? "success" : status === "in-progress" ? "info" : "neutral"} size="sm" dot>
                                {text}
                              </StatusChip>
                            }
                            options={STATUS}
                            onPick={(v) => void report(set.mutateAsync({ sectionId: s.section.id, chapterId: c.id, status: v as ProgressStatus }).then(() => true), `${s.section.title}: ${c.title} updated`)}
                          />
                        </li>
                      );
                    })}
                    {!shown.length && <li className="py-2 text-sm text-fg-muted">No chapters in this term.</li>}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}

/* ── School-wide ──────────────────────────────────────────────────────── */

const TONE: Record<SyllabusState, HeatTone> = { "on-track": "present", behind: "late", ahead: "leave" };

export function SyllabusOverview({ yearId, classId, term, onOpen }: { yearId?: string; classId: string; term: number | null; onOpen: (classId: string, subjectId: string, sectionId: string) => void }) {
  const format = useFormat();
  const matrix = useSyllabusMatrix(yearId);
  if (!matrix.data) return <Skeleton className="h-96 w-full rounded-card" />;
  const data = matrix.data;
  const sections = data.sections.filter((s) => !classId || s.classId === classId);
  const ids = new Set(sections.map((s) => s.id));
  const cells = data.cells.filter((c) => ids.has(c.sectionId));
  const subjects = data.subjects.filter((s) => cells.some((c) => c.subjectId === s.id));
  if (!cells.length) return <Card className="p-card"><EmptyState title="No syllabus yet" description="Choose a class and subject, then add its chapters." compact /></Card>;

  const wanted = term ?? data.currentTerm;
  const average = Math.round(cells.reduce((n, c) => n + c.actual, 0) / cells.length);
  const behind = cells.filter((c) => c.state === "behind");
  const behindSections = new Set(behind.map((c) => c.sectionId)).size;
  const remaining = cells.reduce((n, c) => n + (c.remainingByTerm[wanted] ?? 0), 0);
  const first = behind[0];
  const sectionOf = (id: string) => sections.find((s) => s.id === id)!;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <KpiCard label="Average completion" value={average} format={(n) => format.percent(n, 0)} />
        <KpiCard label="Sections behind" value={behindSections} tone={behindSections ? "warning" : undefined} arrow={first ? { label: "Open the first one behind", onClick: () => onOpen(sectionOf(first.sectionId).classId, first.subjectId, first.sectionId) } : undefined} />
        <KpiCard label={`Chapters left in ${data.terms[wanted]?.name ?? "this term"}`} value={remaining} wrapLabel footer="All sections and subjects shown" />
      </div>
      <Card title="Every section and subject" subtitle="Compared with where the plan expects them to be today. Choose a square to open it.">
        <HeatmapGrid
          title="Syllabus progress by section and subject"
          columns={subjects.map((s) => s.name)}
          minWidth="min-w-[36rem]"
          labelWidth="4.5rem"
          legend={(["on-track", "behind", "ahead"] as const).map((s) => ({ tone: TONE[s], label: SYLLABUS_STATE_LABEL[s] }))}
          onCellClick={(sectionId, subjectId) => onOpen(sectionOf(sectionId).classId, subjectId, sectionId)}
          rows={sections.map((section) => {
            const mine = subjects.map((s) => cells.find((c) => c.sectionId === section.id && c.subjectId === s.id));
            const late = mine.filter((c) => c?.state === "behind").length;
            return {
              id: section.id,
              label: section.short,
              summary: `${section.title}: ${late ? `${late} behind` : "on track"}`,
              cells: subjects.map((s, i) => {
                const c = mine[i];
                return c
                  ? { key: s.id, tone: TONE[c.state], text: format.percent(c.actual, 0), label: `${s.name}: ${format.percent(c.actual, 0)} covered, ${format.percent(c.expected, 0)} expected, ${SYLLABUS_STATE_LABEL[c.state]}` }
                  : { key: s.id, tone: "none" as const, label: `${s.name}: no chapters` };
              }),
            };
          })}
        />
      </Card>
    </div>
  );
}
