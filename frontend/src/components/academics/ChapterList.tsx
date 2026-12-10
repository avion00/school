/**
 * Chapters of one class and subject, unit by unit: reorder within a unit,
 * add and edit in place, collapse a unit.
 */
import { useState, type FormEvent } from "react";
import { ChevronDown, Pencil, Plus, Trash2 } from "lucide-react";

import { SortableList } from "@/components/academics/SortableList";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { StatusChip } from "@/components/ui/StatusChip";
import { useFormat } from "@/hooks/useFormat";
import { cn } from "@/lib/utils";
import type { ChapterInput } from "@/services/academicsLearningService";
import type { SyllabusChapter } from "@/types/academics";

type Terms = { index: number; name: string }[];

function ChapterForm({ initial, terms, units, onSave, onCancel }: { initial: ChapterInput; terms: Terms; units: string[]; onSave: (input: ChapterInput) => Promise<boolean>; onCancel: () => void }) {
  const [form, setForm] = useState(initial);
  const [topics, setTopics] = useState(initial.topics.join(", "));
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<ChapterInput>) => setForm((f) => ({ ...f, ...patch }));
  const listId = `units-${initial.id ?? "new"}`;
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const saved = await onSave({ ...form, topics: topics.split(",") });
    if (!saved) setBusy(false);
  };
  return (
    <form onSubmit={(e) => void submit(e)} onKeyDown={(e) => e.key === "Escape" && onCancel()} className="space-y-3 rounded-tile border border-primary/40 bg-surface p-3">
      <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
        <FormField label="Chapter title" required>
          <Input value={form.title} autoFocus onChange={(e) => set({ title: e.target.value })} />
        </FormField>
        <FormField label="Unit">
          <Input value={form.unit} list={listId} onChange={(e) => set({ unit: e.target.value })} />
        </FormField>
      </div>
      <datalist id={listId}>
        {units.map((u) => (
          <option key={u} value={u} />
        ))}
      </datalist>
      <FormField label="Topics" hint="Separate them with commas.">
        <Input value={topics} onChange={(e) => setTopics(e.target.value)} />
      </FormField>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <FormField label="Periods">
          <Input type="number" min={0} max={200} value={form.periodsPlanned} onChange={(e) => set({ periodsPlanned: Number(e.target.value) })} />
        </FormField>
        <FormField label="Term">
          <PremiumSelect value={String(form.term)} onChange={(v) => set({ term: Number(v) })} options={terms.map((t) => ({ value: String(t.index), label: t.name }))} />
        </FormField>
        <FormField label="Finish by">
          <Input type="month" value={form.targetMonth} onChange={(e) => set({ targetMonth: e.target.value })} />
        </FormField>
        <FormField label="Weightage %">
          <Input type="number" min={0} max={100} value={form.weightagePercent} onChange={(e) => set({ weightagePercent: Number(e.target.value) })} />
        </FormField>
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" size="sm" disabled={busy || form.title.trim().length < 2}>
          Save chapter
        </Button>
      </div>
    </form>
  );
}

export function ChapterList({
  chapters,
  allChapters,
  terms,
  canEdit,
  canReorder,
  adding,
  blank,
  onAddDone,
  onSave,
  onRemove,
  onReorder,
}: {
  /** The chapters on screen (filtered by term). */
  chapters: SyllabusChapter[];
  allChapters: SyllabusChapter[];
  terms: Terms;
  canEdit: boolean;
  /** Off while a term filter hides some chapters. */
  canReorder: boolean;
  adding: boolean;
  blank: ChapterInput;
  onAddDone: () => void;
  onSave: (input: ChapterInput) => Promise<boolean>;
  onRemove: (chapter: SyllabusChapter) => void;
  onReorder: (ids: string[]) => void;
}) {
  const format = useFormat();
  const [editing, setEditing] = useState<string | null>(null);
  const [addingTo, setAddingTo] = useState<string | null>(null);
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const units = [...new Map(chapters.map((c) => [c.unitKey, c.unit])).entries()];
  const unitNames = [...new Set(allChapters.map((c) => c.unit))];

  const toggle = (key: string) =>
    setClosed((s) => {
      const next = new Set(s);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  const save = async (input: ChapterInput) => {
    const saved = await onSave(input);
    if (saved) {
      setEditing(null);
      setAddingTo(null);
      onAddDone();
    }
    return saved;
  };

  const reorder = (unitKey: string, ids: string[]) => onReorder(units.flatMap(([key]) => (key === unitKey ? ids : allChapters.filter((c) => c.unitKey === key).map((c) => c.id))));

  const month = (value: string) => format.month(value);

  const row = (c: SyllabusChapter) =>
    editing === c.id ? (
      <div className="py-2">
        <ChapterForm initial={{ ...c }} terms={terms} units={unitNames} onSave={save} onCancel={() => setEditing(null)} />
      </div>
    ) : (
      <div className="flex flex-wrap items-start gap-x-3 gap-y-1 border-t border-border py-2.5">
        <span className="w-6 shrink-0 pt-0.5 text-right text-sm tabular text-fg-muted">{format.number(c.number)}</span>
        <div className="min-w-[12rem] flex-1">
          <p className="text-sm font-medium text-fg">{c.title}</p>
          {c.topics.length > 0 && (
            <ul className="mt-1 flex flex-wrap gap-1" aria-label="Topics">
              {c.topics.map((t) => (
                <li key={t} className="rounded-pill bg-surface-muted px-2 py-0.5 text-xs text-fg-muted">
                  {t}
                </li>
              ))}
            </ul>
          )}
        </div>
        <p className="pt-0.5 text-xs tabular text-fg-muted">
          {format.number(c.periodsPlanned)} periods · {terms[c.term]?.name ?? "—"} · {month(c.targetMonth)}
        </p>
        <span className="w-12 pt-0.5 text-right text-sm font-semibold tabular text-fg">
          <span className="sr-only">Weightage </span>
          {format.percent(c.weightagePercent, 0)}
        </span>
        {canEdit && (
          <span className="flex gap-1">
            <IconButton icon={Pencil} label={`Edit ${c.title}`} size="xs" variant="ghost" onClick={() => setEditing(c.id)} />
            <IconButton icon={Trash2} label={`Remove ${c.title}`} size="xs" variant="ghost" onClick={() => onRemove(c)} />
          </span>
        )}
      </div>
    );

  return (
    <div className="space-y-3">
      {units.map(([key, name]) => {
        const mine = chapters.filter((c) => c.unitKey === key);
        const open = !closed.has(key);
        return (
          <section key={key} className="rounded-tile border border-border p-3" aria-label={`Unit ${name}`}>
            <h3>
              <button type="button" aria-expanded={open} onClick={() => toggle(key)} className="flex w-full items-center gap-2 rounded-control text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50">
                <ChevronDown className={cn("h-4 w-4 text-fg-muted transition-transform duration-fast", !open && "-rotate-90")} aria-hidden />
                <span className="flex-1 text-sm font-semibold text-fg">
                  Unit {format.number(mine[0].unitNo)} · {name}
                </span>
                <StatusChip tone="neutral" size="sm">
                  {format.number(mine.length)} {mine.length === 1 ? "chapter" : "chapters"}
                </StatusChip>
                <span className="text-xs tabular text-fg-muted">
                  {format.number(mine.reduce((n, c) => n + c.periodsPlanned, 0))} periods · {format.percent(mine.reduce((n, c) => n + c.weightagePercent, 0), 0)}
                </span>
              </button>
            </h3>
            {open && (
              <div className="mt-2">
                <SortableList items={mine} labelOf={(c) => c.title} render={row} onReorder={(ids) => reorder(key, ids)} disabled={!canEdit || !canReorder || mine.length < 2} />
                {canEdit &&
                  (addingTo === key ? (
                    <ChapterForm initial={{ ...blank, unit: name }} terms={terms} units={unitNames} onSave={save} onCancel={() => setAddingTo(null)} />
                  ) : (
                    <Button size="sm" variant="ghost" className="mt-1" onClick={() => setAddingTo(key)}>
                      <Plus aria-hidden /> Chapter in {name}
                    </Button>
                  ))}
              </div>
            )}
          </section>
        );
      })}
      {adding && <ChapterForm initial={blank} terms={terms} units={unitNames} onSave={save} onCancel={onAddDone} />}
    </div>
  );
}
