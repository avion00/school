import { useMemo, useState } from "react";
import { BookPlus, Check, MoreVertical, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { inputOfEntry, newEntry, useCurriculumChange } from "@/components/academics/curriculum";
import { ImpactDialog } from "@/components/academics/CurriculumDialogs";
import { CellPick } from "@/components/academics/shared";
import { useMay } from "@/components/academics/state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Dropdown } from "@/components/ui/Dropdown";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { IconButton } from "@/components/ui/icon-button";
import { fieldControlClass } from "@/components/ui/input";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { useCurriculum } from "@/hooks/academics";
import { useFormat } from "@/hooks/useFormat";
import { useUrlState } from "@/hooks/useUrlState";
import { LEVEL_GROUPS } from "@/lib/academics/levels";
import { passMarks } from "@/lib/academics/templates";
import { sectionPeriods } from "@/lib/academics/validate";
import { cn } from "@/lib/utils";
import { academicsService, type CurriculumInput } from "@/services/academicsService";
import type { CurriculumEntry, Subject } from "@/types/academics";

import { SubjectTile } from "./SubjectsList";
import { SUBJECT_TYPE } from "./subjectMeta";

type Field = "periodsPerWeek" | "theoryFM" | "theoryPM" | "practicalFM" | "practicalPM" | "creditHours" | "examDurationMinutes";
type Curriculum = NonNullable<ReturnType<typeof useCurriculum>["data"]>;
type ClassRow = Curriculum["classes"][number];

/** Number typed straight into the table; saved on blur or Enter, Esc puts it back. */
function NumberCell({ value, label, onCommit, disabled, wide }: { value: number; label: string; onCommit: (v: number) => void; disabled: boolean; wide?: boolean }) {
  const format = useFormat();
  if (disabled) return <span className="tabular-nums text-fg">{format.number(value)}</span>;
  return (
    <input
      key={value}
      type="number"
      inputMode="numeric"
      min={0}
      defaultValue={value}
      aria-label={label}
      onFocus={(e) => e.currentTarget.select()}
      onBlur={(e) => {
        const v = Number(e.target.value);
        if (Number.isFinite(v) && v >= 0 && v !== value) onCommit(v);
        else e.target.value = String(value);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          e.currentTarget.value = String(value);
          e.currentTarget.blur();
        }
      }}
      className={cn(
        "h-9 rounded-control border border-transparent bg-surface-muted/70 px-2 text-center text-sm font-medium tabular-nums text-fg transition-colors duration-fast",
        "hover:border-border focus:border-primary focus:bg-surface focus:outline-none focus:ring-2 focus:ring-primary/25 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none",
        wide ? "w-20" : "w-16",
      )}
    />
  );
}

/* ── Class list (left) ─────────────────────────────────────────────────── */

function classStats(data: Curriculum, c: ClassRow) {
  const entries = data.entries.filter((e) => e.classId === c.id);
  const groups = data.groups.filter((g) => g.classId === c.id);
  const firstStream = c.streams[0]?.id ?? null;
  const periods = sectionPeriods(
    entries.filter((e) => e.streamId === null || e.streamId === firstStream),
    groups,
  );
  return { subjects: new Set(entries.map((e) => e.subjectId)).size, periods, over: periods > data.slotsPerWeek };
}

function ClassRail({ data, selected, onSelect }: { data: Curriculum; selected: string; onSelect: (id: string) => void }) {
  const format = useFormat();
  const groups = LEVEL_GROUPS.filter((g) => data.classes.some((c) => c.levelGroup === g.id));
  return (
    <nav aria-label="Classes" className="space-y-4">
      {groups.map((g) => (
        <div key={g.id}>
          <p className="px-3 pb-1.5 text-2xs font-semibold uppercase tracking-wider text-fg-muted">{g.label}</p>
          <ul className="space-y-0.5">
            {data.classes
              .filter((c) => c.levelGroup === g.id)
              .map((c) => {
                const s = classStats(data, c);
                const on = c.id === selected;
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => onSelect(c.id)}
                      aria-current={on ? "true" : undefined}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-tile px-3 py-2.5 text-left transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                        on ? "bg-primary-soft" : "hover:bg-surface-muted",
                      )}
                    >
                      <span className="min-w-0 flex-1">
                        <span className={cn("block truncate text-sm font-medium", on ? "text-primary" : "text-fg")}>{c.name}</span>
                        <span className="block text-xs text-fg-muted">
                          {s.subjects ? `${format.number(s.subjects)} subjects · ${format.number(s.periods)} periods` : "No subjects yet"}
                        </span>
                      </span>
                      {s.over ? (
                        <span className="h-2 w-2 shrink-0 rounded-pill bg-danger" title="More periods than the timetable has" aria-label="Too many periods" />
                      ) : !s.subjects ? (
                        <span className="h-2 w-2 shrink-0 rounded-pill bg-warning" title="No subjects yet" aria-label="No subjects yet" />
                      ) : null}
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

/* ── Add subjects dialog ───────────────────────────────────────────────── */

function AddSubjectsDialog({
  open,
  onClose,
  cls,
  streamId,
  available,
  onCreate,
}: {
  open: boolean;
  onClose: () => void;
  cls: ClassRow;
  streamId: string | null;
  available: Subject[];
  onCreate: () => void;
}) {
  const client = useQueryClient();
  const [picked, setPicked] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const text = q.trim().toLowerCase();
  const list = available.filter((s) => !text || [s.name, s.code, s.nameNe ?? ""].some((t) => t.toLowerCase().includes(text)));
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const add = async () => {
    setBusy(true);
    try {
      for (const id of picked) {
        const s = available.find((x) => x.id === id);
        if (s) await academicsService.saveCurriculumEntry(newEntry(cls.id, streamId, s, cls.level));
      }
      toast.success(`${picked.length} ${picked.length === 1 ? "subject" : "subjects"} added to ${cls.name}`, { description: "Default periods and marks are set; adjust them in the table." });
      setPicked([]);
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't add the subjects. Try again.");
    } finally {
      setBusy(false);
      await client.invalidateQueries();
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o && !busy) {
          setPicked([]);
          setQ("");
          onClose();
        }
      }}
    >
      <DialogContent className="flex max-h-[min(40rem,calc(100dvh-2rem))] max-w-lg flex-col gap-0 overflow-hidden rounded-card border-border bg-surface p-0">
        <div className="border-b border-border px-6 py-4 pr-12">
          <DialogTitle className="text-title">Add subjects to {cls.name}</DialogTitle>
          <DialogDescription className="mt-1 text-sm text-fg-muted">Pick from the school's subjects. Periods and marks start from sensible defaults.</DialogDescription>
        </div>
        <div className="border-b border-border px-6 py-3">
          <label className="relative block">
            <span className="sr-only">Search subjects</span>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted" aria-hidden />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search subjects…" className={cn(fieldControlClass, "h-10 w-full rounded-pill pl-10 pr-4")} />
          </label>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
          {list.length ? (
            <ul className="space-y-0.5" role="listbox" aria-multiselectable aria-label="Subjects">
              {list.map((s) => {
                const on = picked.includes(s.id);
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={on}
                      onClick={() => toggle(s.id)}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-tile px-3 py-2.5 text-left transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                        on ? "bg-primary-soft" : "hover:bg-surface-muted",
                      )}
                    >
                      <SubjectTile subject={s} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-fg">{s.name}</span>
                        <span className="block truncate text-xs text-fg-muted">
                          {s.code} · {[s.components.theory && "Theory", s.components.practical && "Practical"].filter(Boolean).join(" + ")}
                        </span>
                      </span>
                      <StatusChip tone={SUBJECT_TYPE[s.type].tone} size="sm">{SUBJECT_TYPE[s.type].label}</StatusChip>
                      <span className={cn("grid h-5 w-5 shrink-0 place-items-center rounded-[0.375rem] border transition-colors duration-fast", on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-surface")} aria-hidden>
                        {on && <Check className="h-3.5 w-3.5" />}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState compact title={available.length ? "No subjects match" : `${cls.name} already has every subject`} description="Create a new subject if it isn't in the list." />
          )}
        </div>
        <div className="flex items-center gap-3 border-t border-border px-5 py-4">
          <Button variant="ghost" shape="pill" onClick={onCreate}>
            <BookPlus aria-hidden />
            New subject
          </Button>
          <div className="ml-auto flex gap-2">
            <Button variant="outline" shape="pill" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button shape="pill" onClick={() => void add()} disabled={!picked.length} loading={busy}>
              {picked.length ? `Add ${picked.length}` : "Add"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ── One class's subjects (right) ──────────────────────────────────────── */

function ClassPanel({ data, cls, readOnly, onEditSubject, onNewSubject }: { data: Curriculum; cls: ClassRow; readOnly: boolean; onEditSubject: (s: Subject) => void; onNewSubject: () => void }) {
  const format = useFormat();
  const may = useMay(readOnly);
  const canEdit = may("academics.curriculum.edit");
  const change = useCurriculumChange();
  const [stream, setStream] = useState("");
  const [adding, setAdding] = useState(false);

  const streamId = cls.streams.length ? (cls.streams.find((s) => s.id === stream)?.id ?? cls.streams[0].id) : null;
  const subjects = new Map(data.subjects.map((s) => [s.id, s]));
  const entries = data.entries.filter((e) => e.classId === cls.id && (e.streamId === null || e.streamId === streamId)).sort((a, b) => a.order - b.order);
  const groups = data.groups.filter((g) => g.classId === cls.id);
  const periods = sectionPeriods(entries, groups);
  const over = periods > data.slotsPerWeek;
  const senior = cls.level >= 11;
  const marks = entries.reduce((n, e) => n + e.theoryFM + e.practicalFM, 0);
  const available = data.subjects.filter((s) => s.status === "active" && !entries.some((e) => e.subjectId === s.id));

  const sets = [
    { id: "core", title: "Compulsory", hint: "", rows: entries.filter((e) => !e.optionalGroupId) },
    ...groups.map((g) => ({ id: g.id, title: g.name, hint: `Students choose ${g.chooseCount}`, rows: entries.filter((e) => e.optionalGroupId === g.id) })),
  ].filter((s) => s.rows.length);

  const set = (entry: CurriculumEntry, field: Field, value: number) => {
    const patch: Partial<CurriculumInput> = { [field]: value };
    // A new full mark brings the usual pass mark with it.
    if (field === "theoryFM") patch.theoryPM = passMarks(value);
    if (field === "practicalFM") patch.practicalPM = passMarks(value);
    void change.save({ ...inputOfEntry(entry), ...patch });
  };

  const th = "px-2 py-2.5 text-center text-xs font-medium text-fg-muted";
  const td = "px-2 py-2 text-center";
  const colCount = 7 + (senior ? 1 : 0) + (canEdit ? 1 : 0);

  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-[14rem] flex-1">
          <h2 className="text-title font-semibold text-fg">{cls.name}</h2>
          <p className="mt-0.5 text-sm text-fg-muted">
            {format.number(entries.length)} subjects · {format.number(marks)} full marks ·{" "}
            <span className={cn(over && "font-medium text-danger")}>
              {format.number(periods)} of {format.number(data.slotsPerWeek)} periods a week{over ? ", more than the timetable has" : ""}
            </span>
          </p>
        </div>
        {canEdit && (
          <div className="flex shrink-0 gap-2">
            <Button shape="pill" onClick={() => setAdding(true)}>
              <Plus aria-hidden />
              Add subjects
            </Button>
          </div>
        )}
      </div>

      <div role="meter" aria-label={`${periods} of ${data.slotsPerWeek} periods used`} aria-valuemin={0} aria-valuemax={data.slotsPerWeek} aria-valuenow={periods} className="h-1.5 overflow-hidden rounded-pill bg-surface-muted">
        <div className={cn("h-full origin-left rounded-pill transition-transform duration-normal", over ? "bg-danger" : "bg-primary")} style={{ transform: `scaleX(${Math.min(1, periods / Math.max(1, data.slotsPerWeek))})` }} />
      </div>

      {cls.streams.length > 1 && <SegmentedControl options={cls.streams.map((s) => ({ value: s.id, label: s.name }))} value={streamId ?? ""} onChange={setStream} ariaLabel="Stream" variant="pills" size="sm" />}

      {entries.length ? (
        <div className="overflow-x-auto rounded-tile border border-border">
          <table className="w-full min-w-[46rem] text-sm">
            <caption className="sr-only">Subjects of {cls.name}</caption>
            <thead className="bg-surface-muted/60">
              <tr>
                <th scope="col" rowSpan={2} className="px-4 py-2.5 text-left text-xs font-medium text-fg-muted">
                  Subject
                </th>
                <th scope="col" rowSpan={2} className={th}>
                  Periods / week
                </th>
                <th scope="colgroup" colSpan={2} className={cn(th, "pb-0")}>
                  Theory
                </th>
                <th scope="colgroup" colSpan={2} className={cn(th, "pb-0")}>
                  Practical
                </th>
                {senior && (
                  <th scope="col" rowSpan={2} className={th}>
                    Credit hrs
                  </th>
                )}
                <th scope="col" rowSpan={2} className={th}>
                  Total
                </th>
                {canEdit && <th scope="col" rowSpan={2} className="w-12" aria-label="Actions" />}
              </tr>
              <tr>
                {["Full", "Pass", "Full", "Pass"].map((l, i) => (
                  <th key={i} scope="col" className="px-2 pb-2 text-center text-2xs font-normal text-fg-muted">
                    {l}
                  </th>
                ))}
              </tr>
            </thead>
            {sets.map((s) => (
              <tbody key={s.id}>
                {sets.length > 1 && (
                  <tr className="border-t border-border bg-surface-muted/30">
                    <th scope="colgroup" colSpan={colCount} className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wide text-fg-muted">
                      {s.title}
                      {s.hint && <span className="ml-2 font-normal normal-case tracking-normal">{s.hint}</span>}
                    </th>
                  </tr>
                )}
                {s.rows.map((entry) => {
                  const subject = subjects.get(entry.subjectId);
                  if (!subject) return null;
                  const noPractical = !subject.components.practical;
                  const ungraded = (subject.type === "non-graded" || subject.type === "extra-curricular") && !entry.theoryFM && !entry.practicalFM;
                  return (
                    <tr key={entry.id} className="border-t border-border transition-colors duration-fast hover:bg-surface-muted/30">
                      <th scope="row" className="px-4 py-2.5 text-left font-normal">
                        <span className="flex items-center gap-3">
                          <SubjectTile subject={subject} />
                          <span className="min-w-0">
                            <span className="block truncate font-medium text-fg">{subject.name}</span>
                            <span className="block text-xs text-fg-muted">
                              {groups.length > 0 && canEdit ? (
                                <CellPick
                                  label={`How ${subject.name} is taken`}
                                  value={entry.optionalGroupId ?? ""}
                                  text={entry.optionalGroupId ? "Optional" : "Compulsory"}
                                  options={[{ value: "", label: "Compulsory" }, ...groups.map((g) => ({ value: g.id, label: `Optional: ${g.name}` }))]}
                                  onPick={(v) => void change.save({ ...inputOfEntry(entry), optionalGroupId: v || null, required: !v })}
                                />
                              ) : (
                                <>
                                  {subject.code} · {entry.optionalGroupId ? "Optional" : "Compulsory"}
                                </>
                              )}
                            </span>
                          </span>
                        </span>
                      </th>
                      <td className={td}>
                        <NumberCell value={entry.periodsPerWeek} label={`Periods a week of ${subject.name}`} disabled={!canEdit} onCommit={(v) => set(entry, "periodsPerWeek", v)} />
                      </td>
                      {ungraded ? (
                        <td colSpan={4} className={cn(td, "text-xs text-fg-muted")}>
                          Not graded
                        </td>
                      ) : (
                        <>
                      <td className={td}>
                        <NumberCell value={entry.theoryFM} label={`Theory full marks of ${subject.name}`} disabled={!canEdit} onCommit={(v) => set(entry, "theoryFM", v)} />
                      </td>
                      <td className={td}>
                        <NumberCell value={entry.theoryPM} label={`Theory pass marks of ${subject.name}`} disabled={!canEdit} onCommit={(v) => set(entry, "theoryPM", v)} />
                      </td>
                      {noPractical ? (
                        <td colSpan={2} className={cn(td, "text-xs text-fg-muted")}>
                          No practical
                        </td>
                      ) : (
                        <>
                          <td className={td}>
                            <NumberCell value={entry.practicalFM} label={`Practical full marks of ${subject.name}`} disabled={!canEdit} onCommit={(v) => set(entry, "practicalFM", v)} />
                          </td>
                          <td className={td}>
                            <NumberCell value={entry.practicalPM} label={`Practical pass marks of ${subject.name}`} disabled={!canEdit} onCommit={(v) => set(entry, "practicalPM", v)} />
                          </td>
                        </>
                      )}
                        </>
                      )}
                      {senior && (
                        <td className={td}>
                          <NumberCell value={entry.creditHours ?? 0} label={`Credit hours of ${subject.name}`} disabled={!canEdit} onCommit={(v) => set(entry, "creditHours", v)} />
                        </td>
                      )}
                      <td className={cn(td, "font-semibold tabular-nums text-fg")}>{ungraded ? <span className="font-normal text-fg-muted">—</span> : format.number(entry.theoryFM + entry.practicalFM)}</td>
                      {canEdit && (
                        <td className="py-2 pr-3 text-right">
                          <Dropdown
                            items={[
                              { value: "edit", label: "Edit subject details", icon: Pencil },
                              { value: "remove", label: `Remove from ${cls.name}`, icon: Trash2, tone: "danger", separated: true },
                            ]}
                            onSelect={(v) => (v === "edit" ? onEditSubject(subject) : void change.remove(entry.id))}
                            trigger={<IconButton icon={MoreVertical} label={`Actions for ${subject.name}`} size="sm" variant="ghost" />}
                          />
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            ))}
          </table>
        </div>
      ) : (
        <div className="rounded-tile border border-dashed border-border">
          <EmptyState
            compact
            icon={BookPlus}
            title={`No subjects for ${cls.name} yet`}
            description="Pick the subjects this class studies. Periods and marks start from sensible defaults."
            action={
              canEdit ? (
<Button shape="pill" onClick={() => setAdding(true)}>
                  <Plus aria-hidden />
                  Add subjects
                </Button>
              ) : undefined
            }
          />
        </div>
      )}
      {entries.length > 0 && canEdit && <p className="text-xs text-fg-muted">Type a number and press Enter to save. Changing a full mark sets the usual pass mark.</p>}

      <AddSubjectsDialog
        open={adding}
        onClose={() => setAdding(false)}
        cls={cls}
        streamId={streamId}
        available={available}
        onCreate={() => {
          setAdding(false);
          onNewSubject();
        }}
      />
      <ImpactDialog change={change} />
    </div>
  );
}

/**
 * Subjects class by class: pick a class on the left, set up its subjects on
 * the right (add, remove, periods and marks typed in place).
 */
export function ClassSubjects({ yearId, readOnly, onEditSubject, onNewSubject }: { yearId?: string; readOnly: boolean; onEditSubject: (s: Subject) => void; onNewSubject: () => void }) {
  const query = useCurriculum(yearId);
  const [state, update] = useUrlState({ class: "" });
  const data = query.data;
  const cls = useMemo(() => data?.classes.find((c) => c.id === state.class) ?? data?.classes[0], [data, state.class]);

  if (query.isError) return <ErrorState onRetry={() => void query.refetch()} />;
  if (!data) return <Skeleton className="h-[32rem] w-full rounded-card" />;
  if (!cls) return <EmptyState title="No classes yet" description="Add classes first, then give each its subjects." />;

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-col lg:flex-row lg:items-stretch">
        <aside className="hidden w-64 shrink-0 border-r border-border bg-surface-muted/30 lg:block">
          <div className="scrollbar-auto sticky top-4 h-[calc(100dvh-var(--topbar-height)-2rem)] overflow-y-auto overscroll-contain p-3">
            <ClassRail data={data} selected={cls.id} onSelect={(id) => update({ class: id })} />
          </div>
        </aside>
        <div className="border-b border-border p-4 lg:hidden">
          <PremiumSelect aria-label="Class" value={cls.id} onChange={(v) => update({ class: v })} options={data.classes.map((c) => ({ value: c.id, label: c.name }))} />
        </div>
        <div className="min-w-0 flex-1 p-card">
          <ClassPanel key={cls.id} data={data} cls={cls} readOnly={readOnly} onEditSubject={onEditSubject} onNewSubject={onNewSubject} />
        </div>
      </div>
    </Card>
  );
}
