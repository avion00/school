import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { Eye, Play, Sparkles, Wrench } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DateInput } from "@/components/ui/DateInput";
import { Input } from "@/components/ui/input";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { highlightFlash } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { ReportConfig, ReportFormat, ReportType } from "@/types/attendance";

const REPORT_TYPES: { value: ReportType; label: string }[] = [
  { value: "daily", label: "Daily" },
  { value: "monthly", label: "Monthly" },
  { value: "class-wise", label: "Class-wise" },
  { value: "student-wise", label: "Student-wise" },
  { value: "teacher", label: "Teacher" },
  { value: "defaulters", label: "Defaulters" },
  { value: "late-comers", label: "Late comers" },
];
const FORMATS: { value: ReportFormat; label: string }[] = [
  { value: "pdf", label: "PDF" },
  { value: "excel", label: "Excel" },
  { value: "csv", label: "CSV" },
];
const CLASSES = [{ value: "all", label: "All classes" }, ...Array.from({ length: 10 }, (_, i) => ({ value: `c${i + 1}`, label: `Class ${i + 1}` }))];
const SECTIONS = [
  { value: "all", label: "All sections" },
  { value: "A", label: "Section A" },
  { value: "B", label: "Section B" },
  { value: "C", label: "Section C" },
];
/** Delay between fields when the AI fills the builder (one after another). */
const FILL_STAGGER_MS = 180;

type Field = keyof ReportConfig;

/** What every module's builder shares. Attendance adds section and threshold. */
export interface BuilderConfig {
  type: string;
  from: string;
  to: string;
  classId: string;
  format: ReportFormat;
  sectionId?: string;
  threshold?: number;
}

/** One labelled builder field; flashes the AI accent when it was just filled. */
function Field({ label, flash, children, className }: { label: string; flash: number; children: ReactNode; className?: string }) {
  return (
    <div className={cn("relative isolate space-y-1.5", className)}>
      {flash > 0 && <motion.span key={flash} aria-hidden variants={highlightFlash} initial="hidden" animate="show" className="pointer-events-none absolute -inset-1.5 -z-10 rounded-tile bg-ai-light" />}
      <p className="text-sm font-medium text-fg">{label}</p>
      {children}
    </div>
  );
}

/**
 * Report builder: type, date range, class, section, format (and a % for
 * defaulters), plus an AI line that fills the fields from a sentence.
 * The caller owns the config; `onDescribe` turns text into config fields.
 * Other modules pass their own `types`, hide the section field, add fields
 * through `extra` and leave out `onDescribe` (no AI line).
 */
export function ReportBuilder<C extends BuilderConfig = ReportConfig>({
  value,
  onChange,
  onPreview,
  onGenerate,
  onDescribe,
  generating,
  types = REPORT_TYPES,
  showSection = true,
  extra,
  className,
}: {
  value: C;
  onChange: (next: C) => void;
  onPreview: () => void;
  onGenerate: () => void;
  /** AI parsing: resolves the fields the text mentions and a short summary. */
  onDescribe?: (text: string) => Promise<{ config: Partial<C>; summary: string }>;
  generating?: boolean;
  types?: { value: string; label: string }[];
  showSection?: boolean;
  /** More fields, before the format. */
  extra?: ReactNode;
  className?: string;
}) {
  const [text, setText] = useState("");
  const [thinking, setThinking] = useState(false);
  const [summary, setSummary] = useState("");
  const [flash, setFlash] = useState<Partial<Record<Field, number>>>({});
  const timers = useRef<number[]>([]);
  const latest = useRef(value);
  latest.current = value;
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  const set = <K extends keyof BuilderConfig>(key: K, v: BuilderConfig[K]) => onChange({ ...latest.current, [key]: v });

  const describe = async () => {
    const q = text.trim();
    if (!q || !onDescribe) return;
    setThinking(true);
    try {
      const r = await onDescribe(q);
      const entries = Object.entries(r.config) as [Field, unknown][];
      if (!entries.length) {
        toast.info("I couldn't find report details in that. Try “late comers in Class 8 this month as Excel”.");
        return;
      }
      timers.current.forEach((t) => window.clearTimeout(t));
      timers.current = entries.map(([key, v], i) =>
        window.setTimeout(() => {
          onChange({ ...latest.current, [key]: v });
          setFlash((f) => ({ ...f, [key]: (f[key] ?? 0) + 1 }));
        }, i * FILL_STAGGER_MS),
      );
      setSummary(r.summary);
    } catch {
      toast.error("Couldn't read that description.");
    } finally {
      setThinking(false);
    }
  };

  return (
    <Card title="Report Builder" icon={Wrench} className={className}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <Field label="Report Type" flash={flash.type ?? 0}>
            <SegmentedControl options={types} value={value.type} onChange={(v) => set("type", v)} semantics="radio" variant="pills" size="xs" ariaLabel="Report type" className="flex-wrap" />
          </Field>
          <Field label="Date Range" flash={(flash.from ?? 0) + (flash.to ?? 0)}>
            <div className="flex items-center gap-2">
              <DateInput aria-label="From" value={value.from} max={value.to} onChange={(e) => e.target.value && set("from", e.target.value)} className="w-40" />
              <span className="text-fg-muted" aria-hidden>
                –
              </span>
              <DateInput aria-label="To" value={value.to} min={value.from} onChange={(e) => e.target.value && set("to", e.target.value)} className="w-40" />
            </div>
          </Field>
          <Field label="Class" flash={flash.classId ?? 0} className="w-44">
            <PremiumSelect value={value.classId} onChange={(v) => set("classId", v)} options={CLASSES} aria-label="Class" />
          </Field>
          {showSection && (
            <Field label="Section" flash={flash.sectionId ?? 0} className="w-40">
              <PremiumSelect value={value.sectionId ?? "all"} onChange={(v) => set("sectionId", v)} options={SECTIONS} aria-label="Section" />
            </Field>
          )}
          {value.type === "defaulters" && (
            <Field label="Below (%)" flash={flash.threshold ?? 0} className="w-28">
              <Input type="number" min={1} max={100} value={value.threshold ?? 75} onChange={(e) => set("threshold", Math.max(1, Math.min(100, Number(e.target.value) || 75)))} aria-label="Attendance below percent" />
            </Field>
          )}
          {extra}
          <Field label="Format" flash={flash.format ?? 0}>
            <SegmentedControl options={FORMATS} value={value.format} onChange={(v) => set("format", v)} semantics="radio" variant="pills" size="xs" ariaLabel="Format" />
          </Field>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {onDescribe ? (
            <form
              className="flex min-w-[16rem] flex-1 items-center gap-3 rounded-pill border border-ai/20 bg-ai-gradient py-1.5 pl-4 pr-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                void describe();
              }}
            >
              <label htmlFor="describe-report" className="flex shrink-0 items-center gap-2 text-sm font-medium text-ai">
                <Sparkles className="h-4 w-4" aria-hidden />
                Describe a report
              </label>
              <span aria-hidden className="h-5 w-px bg-ai/20" />
              <input
                id="describe-report"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="e.g. ‘students below 80% in Class 9 this term’"
                className="min-w-0 flex-1 bg-transparent text-sm text-fg placeholder:text-fg-muted focus:outline-none"
              />
              <Button type="submit" variant="ai" size="sm" shape="pill" loading={thinking} disabled={!text.trim()}>
                Fill
              </Button>
            </form>
          ) : (
            <span className="flex-1" />
          )}
          <Button variant="outline-primary" size="lg" shape="pill" onClick={onPreview}>
            <Eye aria-hidden />
            Preview
          </Button>
          <Button size="lg" shape="pill" onClick={onGenerate} loading={generating}>
            <Play aria-hidden />
            Generate
          </Button>
        </div>
        <p className="sr-only" aria-live="polite">
          {summary ? `Filled from your description: ${summary}` : ""}
        </p>
        {summary && (
          <p className="flex items-center gap-1.5 text-xs font-medium text-ai">
            <Sparkles className="h-3.5 w-3.5" aria-hidden />
            Filled: {summary}
          </p>
        )}
      </div>
    </Card>
  );
}
