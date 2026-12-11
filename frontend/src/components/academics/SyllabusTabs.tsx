/** Pieces of one class and subject's syllabus: the import dialog and section progress. */
import { useEffect, useState, type ReactNode } from "react";
import { BellRing, ChevronDown } from "lucide-react";
import { toast } from "sonner";

import { ActionDialog, CellPick, PreviewList, TeacherName } from "@/components/academics/shared";
import { report } from "@/components/academics/state";
import { SyllabusProgressBar, SyllabusStateChip } from "@/components/academics/SyllabusProgressBar";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/EmptyState";
import { FileDropzone } from "@/components/ui/FileDropzone";
import { KpiCard } from "@/components/ui/KpiCard";
import { StatusChip } from "@/components/ui/StatusChip";
import { useAcademicsWrite, useChapterImportPreview } from "@/hooks/academics";
import { useFormat } from "@/hooks/useFormat";
import { parseImportFile } from "@/lib/studentImport";
import { cn } from "@/lib/utils";
import { academicsSyllabusService, type ChapterImportRow } from "@/services/academicsLearningService";
import type { ProgressStatus } from "@/types/academics";

export type Syllabus = NonNullable<Awaited<ReturnType<typeof academicsSyllabusService.getSyllabus>>>;

/* ── Chapters ─────────────────────────────────────────────────────────── */

export function ImportDialog({ open, classId, subjectId, onClose }: { open: boolean; classId: string; subjectId: string; onClose: () => void }) {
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

/* ── Progress ─────────────────────────────────────────────────────────── */

const STATUS: { value: ProgressStatus; label: string }[] = [
  { value: "not-started", label: "Not started" },
  { value: "in-progress", label: "In progress" },
  { value: "completed", label: "Completed" },
];

export function ProgressTab({ subjectId, data, term, canRemind, initialSection, embedded }: { subjectId: string; data: Syllabus; term: number | null; canRemind: boolean; initialSection?: string; /** Inside another card: no KPI row or card of its own. */ embedded?: boolean }) {
  const format = useFormat();
  const [open, setOpen] = useState(initialSection ?? "");
  const [onlyBehind, setOnlyBehind] = useState(false);
  useEffect(() => setOpen(initialSection ?? ""), [initialSection]);
  const set = useAcademicsWrite((i: { sectionId: string; chapterId: string; status: ProgressStatus }) => academicsSyllabusService.setProgress(i.sectionId, subjectId, [i.chapterId], i.status));
  const remind = useAcademicsWrite((sectionId: string) => academicsSyllabusService.remindTeacher(sectionId, subjectId));

  const tracked = data.sections.filter((s) => s.progress);
  if (!tracked.length && embedded) return <EmptyState title="No progress to show" description={data.chapters.length ? "This class has no sections with a timetable." : "Add chapters first."} compact />;
  if (!tracked.length) return <Card className="p-card"><EmptyState title="No progress to show" description={data.chapters.length ? "This class has no sections with a timetable." : "Add chapters first."} compact /></Card>;

  const wanted = term ?? data.currentTerm;
  const termChapters = data.chapters.filter((c) => c.term === wanted);
  const average = Math.round(tracked.reduce((n, s) => n + s.progress!.actual, 0) / tracked.length);
  const behind = tracked.filter((s) => s.progress!.state === "behind");
  const remainingCount = tracked.reduce((n, s) => n + termChapters.filter((c) => s.statuses[c.id] !== "completed").length, 0);
  const rows = onlyBehind ? behind : data.sections;
  const shown = term === null ? data.chapters : termChapters;

  const wrap = (list: ReactNode) =>
    embedded ? (
      <>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-fg-muted">
            {format.percent(average, 0)} covered on average · {format.number(remainingCount)} {remainingCount === 1 ? "chapter" : "chapters"} left in {data.terms[wanted]?.name ?? "this term"}. The mark on each bar is where the plan expects the section to be today.
          </p>
          {behind.length > 0 && (
            <Button size="sm" variant={onlyBehind ? "primary" : "outline"} shape="pill" onClick={() => setOnlyBehind((v) => !v)}>
              {onlyBehind ? "Show all sections" : `Only ${format.number(behind.length)} behind`}
            </Button>
          )}
        </div>
        {list}
      </>
    ) : (
      <Card title="Sections" subtitle="The mark on each bar is where the plan expects the class to be today.">
        {list}
      </Card>
    );

  return (
    <div className="space-y-4">
      {!embedded && <div className="grid gap-3 sm:grid-cols-3">
        <KpiCard label="Average completion" value={average} format={(n) => format.percent(n, 0)} />
        <KpiCard label="Sections behind" value={behind.length} tone={behind.length ? "warning" : undefined} arrow={behind.length ? { label: onlyBehind ? "Show all sections" : "Show only sections behind", onClick: () => setOnlyBehind((v) => !v) } : undefined} />
        <KpiCard label={`Chapters left in ${data.terms[wanted]?.name ?? "this term"}`} value={remainingCount} wrapLabel footer="Across the sections shown" />
      </div>}
      {wrap(
        <ul className={cn("divide-y divide-border", embedded && "rounded-tile border border-border px-4")} aria-live="polite">
          {rows.map((s) => {
            const expanded = open === s.section.id;
            return (
              <li key={s.section.id} className="py-3">
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 lg:grid lg:grid-cols-[minmax(11rem,13rem)_minmax(0,1fr)_auto]">
                  <button type="button" aria-expanded={expanded} onClick={() => setOpen(expanded ? "" : s.section.id)} className="flex min-w-[11rem] items-center gap-2 rounded-control text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50">
                    <ChevronDown className={cn("h-4 w-4 shrink-0 text-fg-muted transition-transform duration-fast", !expanded && "-rotate-90")} aria-hidden />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-fg">{s.section.title}</span>
                      <span className="block text-xs text-fg-muted">
                        <TeacherName teacher={s.teacher} />
                      </span>
                    </span>
                  </button>
                  {s.progress ? (
                    <div className="min-w-[14rem] flex-1 space-y-1">
                      <SyllabusProgressBar actual={s.progress.actual} expected={s.progress.expected} state={s.progress.state} label={s.section.title} />
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <SyllabusStateChip state={s.progress.state} />
                        <span className="text-xs tabular text-fg-muted">
                          {format.number(s.progress.done)} of {format.number(s.progress.total)} chapters
                          {s.progress.lastUpdated ? ` · updated ${format.date(s.progress.lastUpdated, { style: "dayMonth" })}` : " · not updated yet"}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <span className="text-sm text-fg-muted">No chapters</span>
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
        </ul>,
      )}
    </div>
  );
}
