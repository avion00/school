/** The four steps of the custom report builder, in plain words. */
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, horizontalListSortingStrategy, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { motion } from "framer-motion";
import { CalendarCheck, ChartColumn, Check, GraduationCap, GripVertical, Plus, Table2, Trash2, Users, Wallet, Briefcase, ChartNoAxesColumn, type LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField } from "@/components/ui/form-field";
import { IconButton } from "@/components/ui/icon-button";
import { IconTile } from "@/components/ui/IconTile";
import { Input } from "@/components/ui/input";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { highlightFlash } from "@/lib/motion";
import { FIELDS, fieldOf, isNumeric, normaliseSpec, OPERATORS, operatorsFor, subjectOf, toggleTopic, TOPICS } from "@/lib/reports/builder";
import { cn } from "@/lib/utils";
import type { BuilderField, BuilderLayout, BuilderRule, BuilderSpec, RuleOp, TopicId } from "@/types/reports";

export interface StepProps {
  spec: BuilderSpec;
  onChange: (next: BuilderSpec) => void;
}

const TOPIC_ICON: Record<TopicId, LucideIcon> = { students: GraduationCap, attendance: CalendarCheck, exams: ChartNoAxesColumn, fees: Wallet, staff: Briefcase };
const GROUP_LABEL: Record<TopicId, string> = { students: "Student details", attendance: "Attendance", exams: "Exams", fees: "Fees", staff: "Staff details" };
const DEFAULT_FIELDS: Partial<Record<TopicId, string[]>> = { students: ["name", "classSection"], attendance: ["attendancePct"], exams: ["lastPercent", "lastGpa"], fees: ["feeDue"], staff: ["staffName", "department", "staffPhone"] };

/* ── 1 · What is it about? ────────────────────────────────────────────── */

export function TopicStep({ spec, onChange }: StepProps) {
  const pick = (topic: TopicId) => {
    const topics = toggleTopic(spec.topics, topic);
    // Picking a topic ticks its most useful details, so the preview shows something at once.
    const added = topics.includes(topic) ? (DEFAULT_FIELDS[topic] ?? []) : [];
    const needsName = topics.length > 0 && !topics.includes("staff") && !spec.fields.includes("name") ? ["name", "classSection"] : [];
    onChange(normaliseSpec({ ...spec, topics, fields: [...new Set([...needsName, ...spec.fields, ...added])] }));
  };
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {TOPICS.map((t) => {
        const on = spec.topics.includes(t.id);
        return (
          <li key={t.id}>
            <button
              type="button"
              aria-pressed={on}
              onClick={() => pick(t.id)}
              className={cn(
                "flex h-full w-full items-start gap-3 rounded-tile border p-4 text-left transition-transform duration-fast hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 active:scale-[0.98]",
                on ? "border-primary bg-primary-soft" : "border-border bg-surface",
              )}
            >
              <IconTile icon={TOPIC_ICON[t.id]} />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-fg">{t.label}</span>
                <span className="block text-sm text-fg-muted">{t.description}</span>
              </span>
              <span aria-hidden className={cn("grid h-5 w-5 place-items-center rounded-pill border", on ? "border-primary bg-primary text-primary-foreground" : "border-border")}>
                {on && <Check className="h-3.5 w-3.5" />}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/* ── 2 · What should it show? ─────────────────────────────────────────── */

function ColumnChip({ id }: { id: string }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }}>
      <button
        type="button"
        className={cn(
          "flex cursor-grab touch-none items-center gap-1.5 rounded-control border border-border bg-surface-muted px-2.5 py-1.5 text-sm text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
          isDragging && "cursor-grabbing shadow-pop",
        )}
        {...attributes}
        {...listeners}
        aria-label={`Move column ${fieldOf(id)?.label}`}
      >
        <GripVertical className="h-3.5 w-3.5 text-fg-muted" aria-hidden />
        {fieldOf(id)?.label}
      </button>
    </li>
  );
}

export function FieldStep({ spec, onChange, flash }: StepProps & { flash: number }) {
  const staff = subjectOf(spec) === "staff";
  const groups: TopicId[] = staff ? ["staff"] : ["students", "attendance", "exams", "fees"];
  const toggle = (field: BuilderField, on: boolean) => {
    const topics = on && !spec.topics.includes(field.topic) ? toggleTopic(spec.topics, field.topic) : spec.topics;
    const fields = on ? [...spec.fields, field.id] : spec.fields.filter((id) => id !== field.id);
    onChange(normaliseSpec({ ...spec, topics, fields }));
  };
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    onChange({ ...spec, fields: arrayMove(spec.fields, spec.fields.indexOf(String(active.id)), spec.fields.indexOf(String(over.id))) });
  };
  return (
    <div className="space-y-5">
      <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
        {groups.map((group) => (
          <fieldset key={group}>
            <legend className="mb-2 text-sm font-semibold text-fg">{GROUP_LABEL[group]}</legend>
            <div className="space-y-2">
              {FIELDS.filter((f) => f.topic === group).map((f) => {
                const on = spec.fields.includes(f.id);
                return (
                  <label key={f.id} className="relative isolate flex items-center gap-2.5 text-sm text-fg">
                    {/* Fields filled from a description light up. */}
                    {on && flash > 0 && <motion.span key={flash} aria-hidden variants={highlightFlash} initial="hidden" animate="show" className="pointer-events-none absolute -inset-1 -z-10 rounded-control bg-ai-light" />}
                    <Checkbox checked={on} onCheckedChange={(v) => toggle(f, v === true)} />
                    {f.label}
                  </label>
                );
              })}
            </div>
          </fieldset>
        ))}
      </div>
      {spec.fields.length > 1 && (
        <div className="border-t border-border pt-4">
          <p className="mb-2 text-sm font-semibold text-fg">Order of columns</p>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={spec.fields} strategy={horizontalListSortingStrategy}>
              <ul className="flex flex-wrap gap-2">
                {spec.fields.map((id) => (
                  <ColumnChip key={id} id={id} />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
        </div>
      )}
    </div>
  );
}

/* ── 3 · Which ones? ──────────────────────────────────────────────────── */

export function RuleStep({ spec, onChange }: StepProps) {
  const staff = subjectOf(spec) === "staff";
  const offered = FIELDS.filter((f) => (staff ? f.topic === "staff" : f.topic !== "staff" && (f.topic === "students" || spec.topics.includes(f.topic))));
  const set = (id: string, patch: Partial<BuilderRule>) => onChange({ ...spec, rules: spec.rules.map((r) => (r.id === id ? { ...r, ...patch } : r)) });
  const add = () => {
    const first = offered.find(isNumeric) ?? offered[0];
    if (first) onChange({ ...spec, rules: [...spec.rules, { id: `r${Date.now().toString(36)}`, field: first.id, op: operatorsFor(first)[0], value: "" }] });
  };
  return (
    <div className="space-y-3">
      <p className="text-sm text-fg-muted">
        {spec.rules.length ? `Only ${staff ? "staff" : "students"} who match every line are listed.` : `Every ${staff ? "teacher" : "student"} is listed. Add a line to narrow it down.`}
      </p>
      {spec.rules.map((rule) => {
        const field = fieldOf(rule.field)!;
        return (
          <div key={rule.id} className="flex flex-wrap items-end gap-2 rounded-tile border border-border p-3">
            <div className="min-w-40 flex-1">
              <FormField label="Which">
                <PremiumSelect
                  aria-label="Which detail"
                  value={rule.field}
                  options={offered.map((f) => ({ value: f.id, label: f.label }))}
                  onChange={(v) => set(rule.id, { field: v, op: operatorsFor(fieldOf(v)!)[0], value: "" })}
                />
              </FormField>
            </div>
            <div className="w-36">
              <FormField label="Condition">
                <PremiumSelect aria-label="Condition" value={rule.op} options={operatorsFor(field).map((op) => ({ value: op, label: OPERATORS[op] }))} onChange={(op) => set(rule.id, { op: op as RuleOp })} />
              </FormField>
            </div>
            <div className="w-32">
              <FormField label="Value">
                <Input value={rule.value} inputMode={isNumeric(field) ? "decimal" : "text"} placeholder={isNumeric(field) ? "80" : "10A"} onChange={(e) => set(rule.id, { value: e.target.value })} />
              </FormField>
            </div>
            <IconButton icon={Trash2} label="Remove this line" variant="outline" onClick={() => onChange({ ...spec, rules: spec.rules.filter((r) => r.id !== rule.id) })} />
          </div>
        );
      })}
      <Button variant="soft" shape="pill" onClick={add} disabled={!offered.length}>
        <Plus aria-hidden /> Add a line
      </Button>
    </div>
  );
}

/* ── 4 · How should it look? ──────────────────────────────────────────── */

export function LayoutStep({ spec, onChange }: StepProps) {
  const numeric = spec.fields.map((id) => fieldOf(id)!).filter(isNumeric);
  return (
    <div className="space-y-4">
      <SegmentedControl<BuilderLayout>
        ariaLabel="How should it look?"
        semantics="radio"
        variant="pills"
        value={spec.layout}
        onChange={(layout) => onChange(normaliseSpec({ ...spec, layout }))}
        options={[
          { value: "table", label: "Table", icon: Table2 },
          { value: "chart", label: "Chart", icon: ChartColumn },
          { value: "both", label: "Both", icon: Users },
        ]}
      />
      {spec.layout !== "table" &&
        (numeric.length ? (
          <FormField label="The chart shows">
            <PremiumSelect aria-label="The chart shows" value={spec.chartField ?? ""} options={numeric.map((f) => ({ value: f.id, label: f.label }))} onChange={(chartField) => onChange({ ...spec, chartField })} />
          </FormField>
        ) : (
          <p className="text-sm text-warning">A chart needs a number to show. Add attendance, GPA or fee due in step 2.</p>
        ))}
      <FormField label="Report name" hint="Leave empty to name it from your choices.">
        <Input value={spec.title} onChange={(e) => onChange({ ...spec, title: e.target.value })} />
      </FormField>
    </div>
  );
}
