import { useMemo } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { IconButton } from "@/components/ui/icon-button";
import { StatusChip, type GradeChipTone } from "@/components/ui/StatusChip";
import { gradeFor, type SchemeIssue } from "@/lib/exams/grading";
import { settleSpring } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { GradeBand, GradingScheme } from "@/types/exam";

const FILL: Record<GradeChipTone, string> = {
  "grade-a-plus": "bg-grade-a-plus",
  "grade-a": "bg-grade-a",
  "grade-b-plus": "bg-grade-b-plus",
  "grade-b": "bg-grade-b",
  "grade-c-plus": "bg-grade-c-plus",
  "grade-c": "bg-grade-c",
  "grade-d": "bg-grade-d",
  "grade-ng": "bg-grade-ng",
};

/** A grade with its colour (and text, never colour alone). */
export function GradeChip({ grade, tone, className }: { grade: string; tone: GradeChipTone; className?: string }) {
  return (
    <StatusChip tone={tone} className={cn("min-w-9 justify-center font-semibold", className)}>
      {grade}
    </StatusChip>
  );
}

/**
 * The scheme on a 0–100 band: one coloured segment per grade, labels above,
 * boundaries below. Segments move and resize smoothly when ranges change.
 * (Transforms only: framer-motion `layout` animations never finish exiting
 * inside the settings panel's cross-fade, which froze the section switch.)
 */
export function GradeScaleBand({ bands, className }: { bands: GradeBand[]; className?: string }) {
  const sorted = useMemo(() => [...bands].sort((a, b) => a.min - b.min), [bands]);
  const width = (i: number) => Math.max(0, (sorted[i + 1]?.min ?? 100) - sorted[i].min);
  return (
    <figure className={className} aria-label={`Grade scale: ${sorted.map((b) => `${b.grade} from ${b.min}%`).join(", ")}`}>
      <div className="relative h-4 overflow-hidden" aria-hidden>
        {sorted.map((b, i) => (
          // A full-width layer shifted so that its centred label sits over the segment.
          <motion.span key={b.tone + i} className="absolute inset-x-0 top-0 text-center text-xs font-semibold leading-4 text-fg" initial={false} animate={{ x: `${b.min + width(i) / 2 - 50}%` }} transition={settleSpring}>
            {b.grade}
          </motion.span>
        ))}
      </div>
      <div className="relative mt-1.5 h-8 overflow-hidden rounded-control" aria-hidden>
        {sorted.map((b, i) => (
          <motion.span
            key={b.tone + i}
            className={cn("absolute inset-0 origin-left", FILL[b.tone])}
            initial={false}
            animate={{ x: `${b.min}%`, scaleX: width(i) / 100 }}
            transition={settleSpring}
          />
        ))}
        {/* Hairlines between segments, on their own layers so scaling doesn't thin them. */}
        {sorted.slice(1).map((b, i) => (
          <motion.span key={`edge-${i}`} className="absolute inset-0" initial={false} animate={{ x: `${b.min}%` }} transition={settleSpring}>
            <span className="block h-full w-0.5 bg-surface" />
          </motion.span>
        ))}
      </div>
      <div className="relative mt-1.5 h-4 text-xs tabular text-fg-muted" aria-hidden>
        {[...sorted.map((b) => b.min), 100].map((m, i) => (
          <span key={`${m}-${i}`} className="absolute -translate-x-1/2" style={{ left: `${m}%` }}>
            {m}
          </span>
        ))}
      </div>
    </figure>
  );
}

const SOFT: Record<GradeChipTone, string> = {
  "grade-a-plus": "bg-grade-a-plus/10",
  "grade-a": "bg-grade-a/10",
  "grade-b-plus": "bg-grade-b-plus/10",
  "grade-b": "bg-grade-b/10",
  "grade-c-plus": "bg-grade-c-plus/10",
  "grade-c": "bg-grade-c/10",
  "grade-d": "bg-grade-d/10",
  "grade-ng": "bg-grade-ng/10",
};

const TONES: GradeChipTone[] = ["grade-a-plus", "grade-a", "grade-b-plus", "grade-b", "grade-c-plus", "grade-c", "grade-d", "grade-ng"];

/**
 * Editable grade bands (highest first): grade, min %, max %, grade point,
 * remark. Problems from `validateScheme` show on the cells.
 */
export function GradeBandEditor({ scheme, issues, onChange }: { scheme: GradingScheme; issues: SchemeIssue[]; onChange: (bands: GradeBand[]) => void }) {
  const rows = [...scheme.bands].sort((a, b) => b.min - a.min);
  const set = (row: GradeBand, patch: Partial<GradeBand>) => onChange(scheme.bands.map((b) => (b === row ? { ...b, ...patch } : b)));
  const num = (v: string) => (Number.isFinite(Number(v)) && v.trim() !== "" ? Number(v) : null);
  const issueFor = (b: GradeBand) => issues.find((i) => i.grade === b.grade)?.message;
  const columns: DataTableColumn<GradeBand>[] = [
    { key: "tone", card: "title", header: <span className="sr-only">Colour</span>, width: "w-8", align: "center", render: (b) => <span aria-hidden className={cn("mx-auto block h-5 w-1.5 rounded-pill", FILL[b.tone])} /> },
    { key: "grade", card: "title", header: "Grade", align: "center", width: "w-[16%]", render: (b) => b.grade, edit: { label: "Grade", value: (b) => b.grade, onCommit: (b, v) => v.trim() && set(b, { grade: v.trim() }) }, cellError: (b) => issueFor(b) },
    { key: "min", header: "Min %", align: "center", render: (b) => b.min, edit: { label: "Minimum %", value: (b) => String(b.min), onCommit: (b, v) => num(v) !== null && set(b, { min: num(v) as number }) } },
    { key: "max", header: "Max %", align: "center", render: (b) => b.max, edit: { label: "Maximum %", value: (b) => String(b.max), onCommit: (b, v) => num(v) !== null && set(b, { max: num(v) as number }) } },
    ...(scheme.type === "letter-gpa" ? [{ key: "gp", header: "Grade Point", align: "center" as const, render: (b: GradeBand) => b.gradePoint.toFixed(1), edit: { label: "Grade point", value: (b: GradeBand) => b.gradePoint.toFixed(1), onCommit: (b: GradeBand, v: string) => num(v) !== null && set(b, { gradePoint: num(v) as number }) } }] : []),
    { key: "remark", card: "full", header: "Remark", align: "center", width: "w-[28%]", render: (b) => b.remark, edit: { label: "Remark", value: (b) => b.remark, onCommit: (b, v) => set(b, { remark: v }) } },
    { key: "remove", card: "title", header: <span className="sr-only">Remove</span>, align: "center", width: "w-12", render: (b) => <IconButton icon={Trash2} size="xs" className="h-6 w-6 opacity-60 group-focus-within:opacity-100 group-hover:opacity-100" label={`Remove ${b.grade}`} disabled={scheme.bands.length <= 2} onClick={() => onChange(scheme.bands.filter((x) => x !== b))} /> },
  ];
  return (
    <div className="space-y-2">
      <DataTable empty={{ title: "No grade bands yet", description: "Add a band to start the grading scheme." }} caption={`${scheme.name} bands`} columns={columns} rows={rows} rowKey={(b) => `${b.grade}-${b.min}`} editingRow={() => true} density="tight" ruled editAppearance="ghost" minWidth="min-w-[36rem]" cardsOnPhone />
      <Button
        variant="outline"
        size="sm"
        className="w-full border-dashed border-primary/50 bg-primary-soft/50 text-primary hover:bg-primary-soft"
        onClick={() => {
          const low = [...scheme.bands].sort((a, b) => a.min - b.min);
          // Split the widest band in two.
          const widest = low.reduce((best, b, i) => ((low[i + 1]?.min ?? 101) - b.min > (low[low.indexOf(best) + 1]?.min ?? 101) - best.min ? b : best), low[0]);
          const top = (low[low.indexOf(widest) + 1]?.min ?? 101) - 1;
          const mid = Math.floor((widest.min + top) / 2);
          onChange([...scheme.bands.map((b) => (b === widest ? { ...b, max: mid } : b)), { grade: "New", min: mid + 1, max: top, gradePoint: widest.gradePoint, remark: "", tone: TONES[Math.min(TONES.length - 1, scheme.bands.length)] }]);
        }}
      >
        <Plus aria-hidden />
        Add grade
      </Button>
    </div>
  );
}

/** Marks in → grade, grade point and remark out (morphs as you type). */
export function GradePreview({ scheme, marks, full = 100 }: { scheme: GradingScheme; marks: number; full?: number }) {
  const pct = Math.max(0, Math.min(100, (marks / Math.max(1, full)) * 100));
  const band = gradeFor(pct, scheme);
  return (
    <div className={cn("flex min-h-20 items-center justify-center rounded-tile px-3 py-2 transition-colors duration-normal", SOFT[band.tone])} aria-live="polite">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div key={band.grade} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={settleSpring} className="text-center">
          <p className="text-2xl font-semibold tabular text-fg">
            {band.grade} <span aria-hidden>·</span> {scheme.type === "letter-gpa" ? band.gradePoint.toFixed(1) : `${Math.round(pct)}%`}
          </p>
          <p className="text-sm text-fg-muted">{band.remark}</p>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
