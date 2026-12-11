/** Add or edit one chapter: title, unit, topics, periods, term, finish month and weightage. */
import { useEffect, useState, type KeyboardEvent } from "react";
import { X } from "lucide-react";

import { report } from "@/components/academics/state";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { NumberStepper } from "@/components/ui/NumberStepper";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { useAcademicsWrite } from "@/hooks/academics";
import { useFormat } from "@/hooks/useFormat";
import { cn } from "@/lib/utils";
import { academicsSyllabusService, type ChapterInput } from "@/services/academicsLearningService";

type Terms = { index: number; name: string }[];

function TopicsField({ value, onChange }: { value: string[]; onChange: (next: string[]) => void }) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const parts = draft.split(/[,;]/).map((t) => t.trim()).filter((t) => t && !value.some((v) => v.toLowerCase() === t.toLowerCase()));
    if (parts.length) onChange([...value, ...parts]);
    setDraft("");
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      add();
    } else if (e.key === "Backspace" && !draft && value.length) {
      onChange(value.slice(0, -1));
    }
  };
  return (
    <div className="rounded-control border border-border bg-surface px-2 py-1.5 transition-colors duration-fast focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
      <ul className="flex flex-wrap items-center gap-1.5" aria-label="Topics">
        {value.map((t) => (
          <li key={t} className="flex items-center gap-1 rounded-pill bg-primary-soft py-0.5 pl-2.5 pr-1 text-xs font-medium text-primary">
            {t}
            <button type="button" onClick={() => onChange(value.filter((v) => v !== t))} className="grid h-4 w-4 place-items-center rounded-pill hover:bg-primary/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50" aria-label={`Remove ${t}`}>
              <X className="h-3 w-3" aria-hidden />
            </button>
          </li>
        ))}
        <li className="min-w-[8rem] flex-1">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKey}
            onBlur={add}
            placeholder={value.length ? "Add another…" : "Type a topic and press Enter"}
            aria-label="New topic"
            className="h-7 w-full bg-transparent px-1 text-sm text-fg outline-none placeholder:text-fg-subtle"
          />
        </li>
      </ul>
    </div>
  );
}

export function ChapterDrawer({
  open,
  initial,
  terms,
  units,
  otherWeight,
  onClose,
}: {
  open: boolean;
  /** With an id to edit; without one to add. */
  initial: ChapterInput | null;
  terms: Terms;
  units: string[];
  /** Weightage already given to the other chapters. */
  otherWeight: number;
  onClose: () => void;
}) {
  const format = useFormat();
  const [form, setForm] = useState<ChapterInput | null>(initial);
  useEffect(() => {
    if (open) setForm(initial);
  }, [open, initial]);
  const save = useAcademicsWrite(academicsSyllabusService.saveChapter);
  const set = (patch: Partial<ChapterInput>) => setForm((f) => (f ? { ...f, ...patch } : f));
  const editing = !!initial?.id;
  const total = otherWeight + (form?.weightagePercent ?? 0);
  const valid = !!form && form.title.trim().length >= 2;

  const submit = async () => {
    if (!form || !valid) return;
    const done = await report(save.mutateAsync(form), editing ? "Chapter saved" : `"${form.title.trim()}" added`);
    if (done !== undefined) onClose();
  };

  return (
    <Drawer
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title={editing ? "Edit chapter" : "Add chapter"}
      description={editing ? form?.title : "It joins the plan for every section of this class."}
      footer={
        <div className="flex items-center justify-between gap-3">
          <span className={cn("text-xs tabular", total === 100 ? "text-success" : "text-fg-muted")}>
            Weightage total {format.percent(total, 0)}
            {total !== 100 && " of 100%"}
          </span>
          <div className="flex gap-2">
            <Button variant="outline" shape="pill" onClick={onClose}>
              Cancel
            </Button>
            <Button shape="pill" onClick={() => void submit()} disabled={!valid || save.isPending}>
              {save.isPending ? "Saving…" : editing ? "Save chapter" : "Add chapter"}
            </Button>
          </div>
        </div>
      }
    >
      {form && (
        <form
          className="space-y-5 p-5"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <FormField label="Chapter title" required>
            <Input value={form.title} autoFocus onChange={(e) => set({ title: e.target.value })} placeholder="e.g. Linear equations" />
          </FormField>
          <FormField label="Unit" hint="Chapters with the same unit are grouped, and exam blueprints share marks by unit.">
            <Input value={form.unit} list="syllabus-units" onChange={(e) => set({ unit: e.target.value })} placeholder="e.g. Algebra" />
          </FormField>
          <datalist id="syllabus-units">
            {units.map((u) => (
              <option key={u} value={u} />
            ))}
          </datalist>
          {units.length > 0 && (
            <div className="-mt-3 flex flex-wrap gap-1.5">
              {units.slice(0, 8).map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => set({ unit: u })}
                  className={cn(
                    "rounded-pill border px-2.5 py-1 text-xs transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50",
                    form.unit.trim().toLowerCase() === u.toLowerCase() ? "border-primary bg-primary-soft font-medium text-primary" : "border-border text-fg-muted hover:bg-surface-muted",
                  )}
                >
                  {u}
                </button>
              ))}
            </div>
          )}
          <FormField label="Topics" hint="Press Enter after each one.">
            <TopicsField value={form.topics} onChange={(topics) => set({ topics })} />
          </FormField>
          <FormField label="Term">
            <SegmentedControl options={terms.map((t) => ({ value: String(t.index), label: t.name }))} value={String(form.term)} onChange={(v) => set({ term: Number(v) })} variant="pills" size="sm" ariaLabel="Term" />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Periods planned">
              <NumberStepper value={form.periodsPlanned} onChange={(v) => set({ periodsPlanned: v })} min={0} max={200} label="Periods planned" />
            </FormField>
            <FormField label="Weightage %" hint={otherWeight < 100 ? `${format.percent(Math.max(0, 100 - otherWeight), 0)} left to give` : "The other chapters already use 100%"}>
              <NumberStepper value={form.weightagePercent} onChange={(v) => set({ weightagePercent: v })} min={0} max={100} label="Weightage" />
            </FormField>
          </div>
          <FormField label="Finish by" hint="Progress is compared with this month.">
            <Input type="month" value={form.targetMonth} onChange={(e) => set({ targetMonth: e.target.value })} />
          </FormField>
          <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
        </form>
      )}
    </Drawer>
  );
}
