/**
 * Syllabus › Plan by class: classes on the left, the class's subjects as
 * tabs, then the chosen subject's chapters (editable) or its section progress.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { BookOpen, Check, Copy, FileUp, ListChecks, MoreHorizontal, Pencil, Plus, Scale, Trash2 } from "lucide-react";

import { SortableList } from "@/components/academics/SortableList";
import { ImportDialog, ProgressTab, type Syllabus } from "@/components/academics/SyllabusTabs";
import { ChapterDrawer } from "@/components/academics/syllabus/ChapterDrawer";
import { subjectPhoto } from "@/components/academics/subjects/subjectMeta";
import { report, useMay } from "@/components/academics/state";
import { Button } from "@/components/ui/button";
import { Card, CardMenu } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { Dropdown } from "@/components/ui/Dropdown";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/input";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { useAcademicsWrite, useSyllabus, useSyllabusMatrix, useSyllabusOptions } from "@/hooks/academics";
import { useFormat } from "@/hooks/useFormat";
import { LEVEL_GROUPS, levelGroupOf } from "@/lib/academics/levels";
import { DURATION, EASE_OUT } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { academicsSyllabusService, type ChapterInput } from "@/services/academicsLearningService";
import type { SyllabusChapter } from "@/types/academics";

type Options = NonNullable<ReturnType<typeof useSyllabusOptions>["data"]>;
type ClassOption = Options["classes"][number];
type Matrix = NonNullable<ReturnType<typeof useSyllabusMatrix>["data"]>;
type MaybeMatrix = Matrix | null | undefined;

/** Average coverage of a class (and optionally one subject) from the matrix. */
function coverage(matrix: MaybeMatrix, classId: string, subjectId?: string) {
  if (!matrix) return null;
  const sections = new Set(matrix.sections.filter((s) => s.classId === classId).map((s) => s.id));
  const cells = matrix.cells.filter((c) => sections.has(c.sectionId) && (!subjectId || c.subjectId === subjectId));
  if (!cells.length) return null;
  return { actual: Math.round(cells.reduce((n, c) => n + c.actual, 0) / cells.length), behind: cells.some((c) => c.state === "behind") };
}

function Meter({ value, tone }: { value: number; tone: "primary" | "warning" }) {
  return (
    <span className="block h-1 overflow-hidden rounded-pill bg-surface-muted" aria-hidden>
      <span className={cn("block h-full origin-left rounded-pill transition-transform duration-slow ease-out", tone === "warning" ? "bg-warning" : "bg-primary")} style={{ transform: `scaleX(${Math.min(1, value / 100)})` }} />
    </span>
  );
}

/* ── Class rail ──────────────────────────────────────────────────────── */

function ClassRail({ classes, matrix, selected, onSelect }: { classes: ClassOption[]; matrix?: MaybeMatrix; selected: string; onSelect: (id: string) => void }) {
  const format = useFormat();
  const ref = useRef<HTMLElement>(null);
  const groups = LEVEL_GROUPS.filter((g) => classes.some((c) => levelGroupOf(c.level) === g.id));
  // Bring the chosen class into view inside the rail, without moving the page.
  useEffect(() => {
    const nav = ref.current;
    const box = nav?.parentElement;
    const item = nav?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!box || !item) return;
    const top = item.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    if (top < box.scrollTop || top + item.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTo({ top: Math.max(0, top - 48) });
  }, [selected]);
  return (
    <nav ref={ref} aria-label="Classes" className="space-y-4">
      {groups.map((g) => (
        <div key={g.id}>
          <p className="px-3 pb-1.5 text-2xs font-semibold uppercase tracking-wider text-fg-muted">{g.label}</p>
          <ul className="space-y-0.5">
            {classes
              .filter((c) => levelGroupOf(c.level) === g.id)
              .map((c) => {
                const on = c.id === selected;
                const cov = coverage(matrix, c.id);
                const chapters = c.subjects.reduce((n, s) => n + s.chapters, 0);
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => onSelect(c.id)}
                      aria-current={on ? "true" : undefined}
                      className={cn(
                        "w-full rounded-tile px-3 py-2.5 text-left transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                        on ? "bg-primary-soft" : "hover:bg-surface-muted",
                      )}
                    >
                      <span className="flex items-center gap-2">
                        <span className={cn("min-w-0 flex-1 truncate text-sm font-medium", on ? "text-primary" : "text-fg")}>{c.name}</span>
                        {cov ? (
                          <span className={cn("text-xs font-semibold tabular", cov.behind ? "text-warning" : on ? "text-primary" : "text-fg-muted")}>{format.percent(cov.actual, 0)}</span>
                        ) : !chapters ? (
                          <span className="h-2 w-2 shrink-0 rounded-pill bg-warning" title="No chapters yet" aria-label="No chapters yet" />
                        ) : null}
                      </span>
                      <span className="mt-0.5 block text-xs text-fg-muted">
                        {format.number(c.subjects.length)} subjects · {chapters ? `${format.number(chapters)} chapters` : "no chapters"}
                      </span>
                      {cov && (
                        <span className="mt-1.5 block">
                          <Meter value={cov.actual} tone={cov.behind ? "warning" : "primary"} />
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/* ── Subject tabs ────────────────────────────────────────────────────── */

function SubjectTabs({ cls, matrix, selected, onSelect }: { cls: ClassOption; matrix?: MaybeMatrix; selected: string; onSelect: (id: string) => void }) {
  const format = useFormat();
  return (
    <div role="tablist" aria-label={`Subjects of ${cls.name}`} className="scrollbar-auto -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
      {cls.subjects.map((s) => {
        const on = s.id === selected;
        const cov = coverage(matrix, cls.id, s.id);
        return (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onSelect(s.id)}
            className={cn(
              "flex shrink-0 items-center gap-2.5 rounded-tile border py-1.5 pl-1.5 pr-3.5 text-left transition-[background-color,border-color,box-shadow] duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
              on ? "border-primary bg-primary-soft shadow-sm" : "border-border bg-surface hover:border-border-strong hover:bg-surface-muted/60",
            )}
          >
            <img src={subjectPhoto({ name: s.name, code: s.short })} alt="" loading="lazy" decoding="async" draggable={false} className="h-9 w-9 rounded-control object-cover" />
            <span className="min-w-0">
              <span className={cn("block whitespace-nowrap text-sm font-medium", on ? "text-primary" : "text-fg")}>{s.name}</span>
              <span className="block whitespace-nowrap text-xs tabular text-fg-muted">
                {s.chapters ? `${format.number(s.chapters)} ch` : "No chapters"}
                {cov && <span className={cn(cov.behind && "text-warning")}> · {format.percent(cov.actual, 0)}</span>}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ── Chapters ────────────────────────────────────────────────────────── */

function UnitTitle({ name, number, canEdit, onRename }: { name: string; number: number; canEdit: boolean; onRename: (name: string) => Promise<boolean> }) {
  const format = useFormat();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  const commit = async () => {
    const next = value.trim();
    if (next && next !== name && !(await onRename(next))) return;
    setEditing(false);
  };
  if (editing)
    return (
      <form
        className="flex min-w-0 flex-1 items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void commit();
        }}
      >
        <Input value={value} autoFocus onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => e.key === "Escape" && (setValue(name), setEditing(false))} className="h-8 max-w-xs" aria-label="Unit name" />
        <Button type="submit" size="sm" shape="pill">
          <Check aria-hidden /> Save
        </Button>
      </form>
    );
  return (
    <div className="group flex min-w-0 flex-1 items-center gap-2">
      <span className="grid h-6 shrink-0 place-items-center rounded-pill bg-surface-muted px-2 text-2xs font-semibold uppercase tracking-wider text-fg-muted">Unit {format.number(number)}</span>
      <h3 className="truncate text-sm font-semibold text-fg">{name}</h3>
      {canEdit && (
        <button
          type="button"
          onClick={() => {
            setValue(name);
            setEditing(true);
          }}
          className="rounded-control p-1 text-fg-muted opacity-0 transition-opacity duration-fast hover:bg-surface-muted hover:text-fg focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 group-hover:opacity-100"
          aria-label={`Rename unit ${name}`}
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden />
        </button>
      )}
    </div>
  );
}

function ChapterRow({ c, terms, canEdit, onEdit, onRemove }: { c: SyllabusChapter; terms: Syllabus["terms"]; canEdit: boolean; onEdit: () => void; onRemove: () => void }) {
  const format = useFormat();
  const shown = c.topics.slice(0, 4);
  return (
    <div className="flex items-start gap-3 py-3">
      <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-pill bg-surface-muted text-xs font-semibold tabular text-fg-muted">{format.number(c.number)}</span>
      <button type="button" onClick={canEdit ? onEdit : undefined} disabled={!canEdit} className="min-w-0 flex-1 rounded-control text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 enabled:cursor-pointer">
        <span className="block text-sm font-medium text-fg">{c.title}</span>
        {c.topics.length > 0 && (
          <span className="mt-1.5 flex flex-wrap gap-1">
            {shown.map((t) => (
              <span key={t} className="rounded-pill bg-surface-muted px-2 py-0.5 text-xs text-fg-muted">
                {t}
              </span>
            ))}
            {c.topics.length > shown.length && <span className="rounded-pill px-1.5 py-0.5 text-xs text-fg-muted">+{format.number(c.topics.length - shown.length)}</span>}
          </span>
        )}
      </button>
      <dl className="hidden shrink-0 items-center gap-5 pt-0.5 text-xs tabular text-fg-muted md:flex">
        <div className="w-20">
          <dt className="sr-only">Term</dt>
          <dd>
            <StatusChip tone="neutral" size="sm">
              {terms[c.term]?.name ?? "—"}
            </StatusChip>
          </dd>
        </div>
        <div className="w-16 text-right">
          <dt className="sr-only">Periods</dt>
          <dd>{format.number(c.periodsPlanned)} periods</dd>
        </div>
        <div className="w-16 text-right">
          <dt className="sr-only">Finish by</dt>
          <dd>{format.month(c.targetMonth)}</dd>
        </div>
        <div className="w-10 text-right">
          <dt className="sr-only">Weightage</dt>
          <dd className="text-sm font-semibold text-fg">{format.percent(c.weightagePercent, 0)}</dd>
        </div>
      </dl>
      {canEdit && (
        <CardMenu
          label={`Options for ${c.title}`}
          items={[
            { label: "Edit chapter", icon: Pencil, onSelect: onEdit },
            { label: "Remove", icon: Trash2, tone: "danger", onSelect: onRemove },
          ]}
        />
      )}
    </div>
  );
}

function ChaptersPanel({ classId, subjectId, data, term, canEdit, onAdd, onEdit }: { classId: string; subjectId: string; data: Syllabus; term: number | null; canEdit: boolean; onAdd: (unit?: string) => void; onEdit: (c: SyllabusChapter) => void }) {
  const format = useFormat();
  const [removing, setRemoving] = useState<SyllabusChapter | null>(null);
  const remove = useAcademicsWrite(academicsSyllabusService.removeChapter);
  const reorder = useAcademicsWrite((ids: string[]) => academicsSyllabusService.reorderChapters(classId, subjectId, ids));
  const rename = useAcademicsWrite((i: { key: string; name: string }) => academicsSyllabusService.renameUnit(classId, subjectId, i.key, i.name));
  const shown = term === null ? data.chapters : data.chapters.filter((c) => c.term === term);
  const units = [...new Map(shown.map((c) => [c.unitKey, c.unit])).entries()];

  if (!data.chapters.length)
    return (
      <EmptyState
        icon={BookOpen}
        title="No chapters yet"
        description={canEdit ? "Add the first chapter, import a file, or copy last year's plan." : "The syllabus for this subject hasn't been entered."}
        action={
          canEdit ? (
            <Button shape="pill" onClick={() => onAdd()}>
              <Plus aria-hidden /> Add chapter
            </Button>
          ) : undefined
        }
      />
    );
  if (!shown.length) return <EmptyState title="No chapters in this term" description="Choose another term, or add a chapter to this one." compact />;

  const reorderUnit = (unitKey: string, ids: string[]) => {
    const keys = [...new Set(data.chapters.map((c) => c.unitKey))];
    void report(reorder.mutateAsync(keys.flatMap((k) => (k === unitKey ? ids : data.chapters.filter((c) => c.unitKey === k).map((c) => c.id)))).then(() => true), "Chapter order saved");
  };

  return (
    <div className="space-y-3">
      {units.map(([key, name]) => {
        const mine = shown.filter((c) => c.unitKey === key);
        return (
          <section key={key} className="rounded-tile border border-border bg-surface" aria-label={`Unit ${name}`}>
            <header className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border bg-surface-muted/40 px-4 py-2.5">
              <UnitTitle name={name} number={mine[0].unitNo} canEdit={canEdit} onRename={async (next) => (await report(rename.mutateAsync({ key, name: next }).then(() => true), `Unit renamed to ${next}`)) !== undefined} />
              <span className="text-xs tabular text-fg-muted">
                {format.number(mine.length)} {mine.length === 1 ? "chapter" : "chapters"} · {format.number(mine.reduce((n, c) => n + c.periodsPlanned, 0))} periods · {format.percent(mine.reduce((n, c) => n + c.weightagePercent, 0), 0)}
              </span>
              {canEdit && (
                <Button size="sm" variant="ghost" shape="pill" onClick={() => onAdd(name)}>
                  <Plus aria-hidden /> Chapter
                </Button>
              )}
            </header>
            <SortableList
              items={mine}
              labelOf={(c) => c.title}
              className="divide-y divide-border px-3"
              itemClassName="bg-transparent"
              render={(c) => <ChapterRow c={c} terms={data.terms} canEdit={canEdit} onEdit={() => onEdit(c)} onRemove={() => setRemoving(c)} />}
              onReorder={(ids) => reorderUnit(key, ids)}
              disabled={!canEdit || term !== null || mine.length < 2}
            />
          </section>
        );
      })}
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
    </div>
  );
}

/* ── Subject panel ───────────────────────────────────────────────────── */

function SubjectPanel({ cls, subject, yearId, term, tab, section, readOnly, onTab }: { cls: ClassOption; subject: ClassOption["subjects"][number]; yearId?: string; term: number | null; tab: "chapters" | "progress"; section: string; readOnly: boolean; onTab: (t: string) => void }) {
  const format = useFormat();
  const may = useMay(readOnly);
  const canEdit = may("academics.syllabus.edit");
  const reduce = useReducedMotion();
  const query = useSyllabus(cls.id, subject.id, yearId);
  const [drawer, setDrawer] = useState<ChapterInput | null>(null);
  const [importing, setImporting] = useState(false);
  const copy = useAcademicsWrite(() => academicsSyllabusService.copyChaptersFromLastYear(cls.id, subject.id));
  const balance = useAcademicsWrite(() => academicsSyllabusService.balanceWeightage(cls.id, subject.id));
  const data = query.data;

  if (query.isError) return <ErrorState onRetry={() => void query.refetch()} />;
  if (!data) return <Skeleton className="h-80 w-full rounded-tile" />;

  const periods = data.chapters.reduce((n, c) => n + c.periodsPlanned, 0);
  const complete = data.weightTotal === 100;
  const units = [...new Set(data.chapters.map((c) => c.unit))];
  const editingId = drawer?.id;
  const otherWeight = data.chapters.filter((c) => c.id !== editingId).reduce((n, c) => n + c.weightagePercent, 0);
  const add = (unit?: string) =>
    setDrawer({
      classId: cls.id,
      subjectId: subject.id,
      unit: unit ?? data.chapters[data.chapters.length - 1]?.unit ?? "",
      title: "",
      topics: [],
      periodsPlanned: 8,
      term: term ?? data.currentTerm,
      targetMonth: data.chapters[data.chapters.length - 1]?.targetMonth ?? new Date().toISOString().slice(0, 7),
      weightagePercent: Math.max(0, 100 - data.weightTotal),
    });
  const edit = (c: SyllabusChapter) => setDrawer({ id: c.id, classId: c.classId, subjectId: c.subjectId, unit: c.unit, title: c.title, topics: [...c.topics], periodsPlanned: c.periodsPlanned, term: c.term, targetMonth: c.targetMonth, weightagePercent: c.weightagePercent });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <img src={subjectPhoto({ name: subject.name, code: subject.short })} alt="" className="h-14 w-14 shrink-0 rounded-tile object-cover shadow-sm" draggable={false} />
        <div className="min-w-[12rem] flex-1">
          <h3 className="text-lg font-semibold text-fg">{subject.name}</h3>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-fg-muted">
            <span>
              {format.number(data.chapters.length)} chapters · {format.number(units.length)} units · {format.number(periods)} periods
            </span>
            {data.chapters.length > 0 && (
              <StatusChip tone={complete ? "success" : "warning"} size="sm" dot>
                Weightage {format.percent(data.weightTotal, 0)}
                {complete ? "" : " of 100%"}
              </StatusChip>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl
            options={[
              { value: "chapters", label: "Chapters", icon: BookOpen },
              { value: "progress", label: "Progress", icon: ListChecks },
            ]}
            value={tab}
            onChange={onTab}
            variant="muted"
            size="sm"
            ariaLabel="Syllabus view"
          />
          {canEdit && (
            <>
              <Dropdown
                items={[
                  { value: "import", label: "Import from a file", icon: FileUp },
                  { value: "copy", label: "Copy last year's chapters", icon: Copy },
                  ...(data.chapters.length && !complete ? [{ value: "balance", label: "Balance weightage by periods", icon: Scale }] : []),
                ]}
                onSelect={(v) => {
                  if (v === "import") setImporting(true);
                  else if (v === "copy") void report(copy.mutateAsync(undefined), (r) => (r.added ? `${r.added} chapters copied from ${r.year}` : `Nothing new to copy from ${r.year}`));
                  else void report(balance.mutateAsync(undefined).then(() => true), "Weightage now adds up to 100%");
                }}
                trigger={
                  <Button variant="outline" shape="pill" aria-label="More syllabus actions">
                    <MoreHorizontal aria-hidden /> More
                  </Button>
                }
              />
              <Button shape="pill" onClick={() => add()}>
                <Plus aria-hidden /> Add Chapter
              </Button>
            </>
          )}
        </div>
      </div>

      {!complete && data.chapters.length > 0 && canEdit && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-tile border border-warning/30 bg-warning-soft px-4 py-2.5 text-sm">
          <span className="text-fg">Chapter weightage adds up to {format.percent(data.weightTotal, 0)}. Exam blueprints need exactly 100%.</span>
          <Button size="sm" variant="outline" shape="pill" disabled={balance.isPending} onClick={() => void report(balance.mutateAsync(undefined).then(() => true), "Weightage now adds up to 100%")}>
            <Scale aria-hidden /> Balance by periods
          </Button>
        </div>
      )}

      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={tab} initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? undefined : { opacity: 0, y: -4 }} transition={{ duration: DURATION.fast, ease: EASE_OUT }}>
          {tab === "chapters" ? (
            <ChaptersPanel classId={cls.id} subjectId={subject.id} data={data} term={term} canEdit={canEdit} onAdd={add} onEdit={edit} />
          ) : (
            <ProgressTab subjectId={subject.id} data={data} term={term} canRemind={canEdit} initialSection={section} embedded />
          )}
        </motion.div>
      </AnimatePresence>

      <ChapterDrawer open={!!drawer} initial={drawer} terms={data.terms} units={units} otherWeight={otherWeight} onClose={() => setDrawer(null)} />
      <ImportDialog open={importing} classId={cls.id} subjectId={subject.id} onClose={() => setImporting(false)} />
    </div>
  );
}

/* ── Workspace ───────────────────────────────────────────────────────── */

export function SyllabusWorkspace({
  yearId,
  readOnly,
  classId,
  subjectId,
  term,
  tab,
  section,
  onChange,
}: {
  yearId?: string;
  readOnly: boolean;
  classId: string;
  subjectId: string;
  term: string;
  tab: "chapters" | "progress";
  section: string;
  onChange: (patch: Partial<Record<"class" | "subject" | "term" | "tab" | "section", string>>) => void;
}) {
  const format = useFormat();
  const options = useSyllabusOptions(yearId);
  const matrix = useSyllabusMatrix(yearId);
  const reduce = useReducedMotion();
  const classes = useMemo(() => options.data?.classes ?? [], [options.data]);
  // Start on the first class and subject that already have a plan.
  const cls = classes.find((c) => c.id === classId) ?? classes.find((c) => c.subjects.some((s) => s.chapters)) ?? classes[0];
  const subject = cls?.subjects.find((s) => s.id === subjectId) ?? cls?.subjects.find((s) => s.chapters) ?? cls?.subjects[0];
  const termNo = term === "" ? null : Number(term);

  if (options.isError) return <ErrorState onRetry={() => void options.refetch()} />;
  if (!options.data) return <Skeleton className="h-[34rem] w-full rounded-card" />;
  if (!cls || !subject) return <EmptyState title="No classes with subjects yet" description="Give classes their subjects first, then plan each subject's chapters here." />;

  const cov = coverage(matrix.data, cls.id);
  const chapters = cls.subjects.reduce((n, s) => n + s.chapters, 0);

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-col lg:flex-row lg:items-stretch">
        <aside className="hidden w-64 shrink-0 border-r border-border bg-surface-muted/30 lg:block">
          <div className="scrollbar-auto sticky top-4 h-[calc(100dvh-var(--topbar-height)-2rem)] overflow-y-auto overscroll-contain p-3">
            <ClassRail classes={classes} matrix={matrix.data} selected={cls.id} onSelect={(id) => onChange({ class: id, subject: "", section: "" })} />
          </div>
        </aside>
        <div className="border-b border-border p-4 lg:hidden">
          <PremiumSelect aria-label="Class" value={cls.id} onChange={(v) => onChange({ class: v, subject: "", section: "" })} options={classes.map((c) => ({ value: c.id, label: c.name }))} />
        </div>
        <div className="min-w-0 flex-1 space-y-5 p-card">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[12rem] flex-1">
              <h2 className="text-title font-semibold text-fg">{cls.name}</h2>
              <p className="mt-0.5 text-sm text-fg-muted">
                {format.number(cls.subjects.length)} subjects · {format.number(chapters)} chapters{cov ? ` · ${format.percent(cov.actual, 0)} covered on average` : ""}
              </p>
            </div>
            <SegmentedControl
              options={[{ value: "", label: "All terms" }, ...options.data.terms.map((t) => ({ value: String(t.index), label: t.name }))]}
              value={term}
              onChange={(v) => onChange({ term: v })}
              variant="pills"
              size="sm"
              ariaLabel="Term"
            />
          </div>
          <SubjectTabs cls={cls} matrix={matrix.data} selected={subject.id} onSelect={(id) => onChange({ subject: id, section: "" })} />
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={`${cls.id}-${subject.id}`} role="tabpanel" initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? undefined : { opacity: 0 }} transition={{ duration: DURATION.fast, ease: EASE_OUT }}>
              <SubjectPanel cls={cls} subject={subject} yearId={yearId} term={termNo} tab={tab} section={section} readOnly={readOnly} onTab={(t) => onChange({ tab: t })} />
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </Card>
  );
}
