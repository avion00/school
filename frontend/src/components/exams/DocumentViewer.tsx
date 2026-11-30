import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, ChevronLeft, ChevronRight, FileText, Highlighter, Minus, Plus } from "lucide-react";

import { SchoolEmblem } from "@/components/exams/SchoolEmblem";
import { Dropdown } from "@/components/ui/Dropdown";
import { IconButton } from "@/components/ui/icon-button";
import { Switch } from "@/components/ui/switch";
import { DURATION, EASE_OUT, pulseOnce } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { PaperContent, PaperQuestion, PaperSection } from "@/types/exam";

type Block = { kind: "section"; section: PaperSection } | { kind: "question"; q: PaperQuestion; section: PaperSection };

/** Rough height of a block in text lines. */
const lines = (b: Block) => (b.kind === "section" ? 1.5 : b.q.text.length > 72 ? 1.7 : 1);
/** Lines that fit a page; the first page also holds the school header. */
const PAGE_LINES = { first: 19, next: 23 };

/** Questions split into A4-sized pages; a group stays together when it fits one page. */
function paginate(content: PaperContent): Block[][] {
  const pages: Block[][] = [];
  let cur: Block[] = [];
  let used = 0;
  const room = () => (pages.length ? PAGE_LINES.next : PAGE_LINES.first);
  const flush = () => {
    if (cur.length) pages.push(cur);
    cur = [];
    used = 0;
  };
  for (const section of content.sections) {
    const blocks: Block[] = [{ kind: "section", section }, ...section.questions.map((q) => ({ kind: "question" as const, q, section }))];
    const size = blocks.reduce((n, b) => n + lines(b), 0);
    if (used + size > room() && size <= PAGE_LINES.next) flush();
    for (const b of blocks) {
      if (used + lines(b) > room()) flush();
      cur.push(b);
      used += lines(b);
    }
  }
  flush();
  return pages;
}

export type HighlightMode = "none" | "hard" | "comments" | "findings";

const HIGHLIGHTS: { value: HighlightMode; label: string }[] = [
  { value: "none", label: "No highlight" },
  { value: "findings", label: "AI findings" },
  { value: "comments", label: "Commented questions" },
  { value: "hard", label: "Hard questions" },
];

export interface DocumentPin {
  /** Number shown in the margin. */
  n: number;
  /** A person's comment (amber) or something the checker found (rose). */
  tone: "comment" | "finding";
  label: string;
}

/**
 * A question paper rendered from its structure as a clean A4 page: page
 * navigation, zoom, a version compare (added / changed questions marked,
 * removed ones listed), numbered pins beside questions and highlights.
 * `focus` scrolls to a question and pulses it ("Go to question").
 */
export function DocumentViewer({
  content,
  compareWith,
  compareLabel,
  pins,
  findings,
  focus,
  onPinClick,
  watermark,
  className,
}: {
  content: PaperContent;
  /** Another version to compare with (shows the switch). */
  compareWith?: PaperContent | null;
  compareLabel?: string;
  /** Question id → margin pin. */
  pins?: Map<string, DocumentPin>;
  /** Question ids the AI / checklist flagged. */
  findings?: Set<string>;
  /** { id, n }: n changes on every "Go to" so the same question can pulse again. */
  focus?: { id: string; n: number } | null;
  onPinClick?: (questionId: string) => void;
  watermark?: string;
  className?: string;
}) {
  const pages = useMemo(() => paginate(content), [content]);
  const [page, setPage] = useState(0);
  const [dir, setDir] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [compare, setCompare] = useState(false);
  const [mode, setMode] = useState<HighlightMode>("none");
  const scroller = useRef<HTMLDivElement>(null);
  const current = Math.min(page, pages.length - 1);

  const oldBy = useMemo(() => new Map((compareWith?.sections ?? []).flatMap((s) => s.questions).map((q) => [q.number, q])), [compareWith]);
  const removed = compare && compareWith ? [...oldBy.values()].filter((q) => !content.sections.some((s) => s.questions.some((x) => x.number === q.number))) : [];

  // Go to question: open its page, then scroll to it.
  useEffect(() => {
    if (!focus) return;
    const p = pages.findIndex((blocks) => blocks.some((b) => b.kind === "question" && b.q.id === focus.id));
    if (p >= 0 && p !== current) {
      setDir(p > current ? 1 : -1);
      setPage(p);
    }
    const t = window.setTimeout(() => scroller.current?.querySelector(`[data-q="${focus.id}"]`)?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 220);
    return () => window.clearTimeout(t);
    // Only when the focus request changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);

  const go = (n: number) => {
    setDir(n > current ? 1 : -1);
    setPage(Math.max(0, Math.min(pages.length - 1, n)));
  };
  const lit = (q: PaperQuestion) => (mode === "hard" ? q.difficulty === "hard" : mode === "comments" ? pins?.get(q.id)?.tone === "comment" : mode === "findings" ? Boolean(findings?.has(q.id)) : false);
  const total = content.sections.reduce((n, s) => n + s.questions.reduce((m, q) => m + q.marks, 0), 0);
  const { header } = content;
  const facts = [
    ["Class", header.classLabel.replace(/^Class\s*/, "")],
    ["Subject", header.subject],
    ["Full Marks", header.fullMarks],
    ["Pass Marks", header.passMarks],
    ["Time", header.time],
  ] as const;

  return (
    <div className={cn("flex flex-col", className)}>
      <div className="flex flex-wrap items-center gap-2 pb-2.5">
        <FileText className="h-5 w-5 text-info" aria-hidden />
        <span className="ml-1 text-sm font-medium tabular text-fg" aria-live="polite">
          {current + 1} / {pages.length}
        </span>
        <IconButton icon={ChevronLeft} size="xs" label="Previous page" disabled={current === 0} onClick={() => go(current - 1)} />
        <IconButton icon={ChevronRight} size="xs" label="Next page" disabled={current === pages.length - 1} onClick={() => go(current + 1)} />
        <div className="flex items-center rounded-pill bg-surface-muted px-1" role="group" aria-label="Zoom">
          <IconButton icon={Minus} size="xs" label="Zoom out" disabled={zoom <= 0.6} onClick={() => setZoom((z) => Math.round((z - 0.1) * 10) / 10)} />
          <span className="w-11 text-center text-xs tabular text-fg">{Math.round(zoom * 100)}%</span>
          <IconButton icon={Plus} size="xs" label="Zoom in" disabled={zoom >= 1.4} onClick={() => setZoom((z) => Math.round((z + 0.1) * 10) / 10)} />
        </div>
        {compareWith && (
          <label className="flex items-center gap-2 text-sm text-fg">
            Compare with {compareLabel ?? "previous"}
            <Switch checked={compare} onCheckedChange={setCompare} aria-label={`Compare with ${compareLabel ?? "the previous version"}`} />
          </label>
        )}
        <span className="ml-auto h-5 w-px bg-border" aria-hidden />
        <Dropdown
          label="Highlight"
          value={mode}
          onSelect={setMode}
          items={HIGHLIGHTS}
          trigger={
            <button type="button" className="flex items-center gap-2 rounded-control px-2 py-1 text-sm text-fg hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
              <span aria-hidden className={cn("flex h-5 w-5 items-center justify-center rounded-sm", mode === "none" ? "bg-accent-gold" : "bg-warning-soft ring-2 ring-warning")}>
                <Highlighter className="h-3 w-3 text-fg" />
              </span>
              Highlight
              <ChevronDown className="h-4 w-4 text-fg-muted" aria-hidden />
            </button>
          }
        />
      </div>

      <div ref={scroller} className="max-h-[46rem] overflow-auto rounded-control bg-surface-muted/60 p-3">
        <AnimatePresence mode="wait" initial={false} custom={dir}>
          <motion.article
            key={current}
            custom={dir}
            initial={{ opacity: 0, x: dir * 24 }}
            animate={{ opacity: 1, x: 0, scale: zoom }}
            exit={{ opacity: 0, x: dir * -24 }}
            transition={{ duration: DURATION.fast, ease: EASE_OUT }}
            style={{ transformOrigin: "top center" }}
            className="relative mx-auto w-full max-w-[48rem] overflow-hidden bg-surface px-10 py-4 text-fg shadow-card"
            aria-label={`${header.subject} paper, page ${current + 1}`}
          >
            {watermark && (
              <span aria-hidden className="pointer-events-none absolute inset-0 flex select-none items-center justify-center text-display font-bold uppercase tracking-widest text-fg opacity-[0.035] [transform:rotate(-30deg)]">
                {watermark}
              </span>
            )}
            {current === 0 && (
              <header className="mb-1">
                <div className="flex items-center justify-center gap-6 border-b border-fg pb-2">
                  <SchoolEmblem className="w-20" />
                  <div className="text-center">
                    <p className="text-2xl font-bold tracking-tight">{header.school}</p>
                    <p className="text-lg font-semibold">{header.exam}</p>
                  </div>
                </div>
                <p className="border-b border-fg py-1.5 text-center text-body">
                  {facts.map(([k, v], i) => (
                    <span key={k}>
                      {i > 0 && " · "}
                      <span className="font-semibold">{k}:</span> {v}
                    </span>
                  ))}
                </p>
              </header>
            )}
            <ol>
              {pages[current].map((b) =>
                b.kind === "section" ? (
                  <li key={b.section.id} className="py-1.5 text-center">
                    <span className="inline-block rounded-pill bg-surface-muted px-5 py-0.5 text-base font-semibold">
                      {b.section.title} ({b.section.questions.length} × {b.section.marksEach} = {b.section.questions.length * b.section.marksEach})
                    </span>
                  </li>
                ) : (
                  <QuestionLine
                    key={b.q.id}
                    q={b.q}
                    old={compare ? oldBy.get(b.q.number) : undefined}
                    added={compare && !oldBy.has(b.q.number)}
                    pin={pins?.get(b.q.id)}
                    lit={lit(b.q)}
                    focused={focus?.id === b.q.id ? focus.n : 0}
                    onPinClick={onPinClick}
                  />
                ),
              )}
            </ol>
            {current === pages.length - 1 && (
              <p className="mt-4 border-t border-border pt-2 text-right text-sm text-fg-muted">
                Total marks: <span className={cn("font-semibold tabular", total === header.fullMarks ? "text-fg" : "text-danger")}>{total}</span> / {header.fullMarks}
              </p>
            )}
            {removed.length > 0 && current === pages.length - 1 && (
              <div className="mt-4 rounded-control bg-danger-soft p-3 text-sm">
                <p className="font-medium text-danger">Removed since {compareLabel}</p>
                <ul className="mt-1 list-inside list-disc text-fg line-through">
                  {removed.map((q) => (
                    <li key={q.id}>
                      Q{q.number}. {q.text}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </motion.article>
        </AnimatePresence>
      </div>
    </div>
  );
}

function QuestionLine({ q, old, added, pin, lit, focused, onPinClick }: { q: PaperQuestion; old?: PaperQuestion; added: boolean; pin?: DocumentPin; lit: boolean; focused: number; onPinClick?: (id: string) => void }) {
  const changed = old && (old.text !== q.text || old.marks !== q.marks);
  return (
    <motion.li
      data-q={q.id}
      key={focused}
      variants={pulseOnce}
      initial="idle"
      animate={focused ? "pulse" : "idle"}
      className={cn("relative grid grid-cols-[2rem_minmax(0,1fr)_2.5rem] items-baseline gap-2 rounded-sm px-1 py-[0.1875rem] text-body", lit && "bg-warning-soft", (changed || added) && "bg-success-soft", focused > 0 && "ring-2 ring-primary")}
    >
      {pin ? (
        <button
          type="button"
          onClick={() => onPinClick?.(q.id)}
          className={cn("absolute -left-8 top-0 flex h-6 w-6 items-center justify-center rounded-pill text-xs font-bold shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary", pin.tone === "comment" ? "bg-accent-gold text-fg" : "bg-danger text-primary-foreground")}
          aria-label={pin.label}
        >
          {pin.n}
        </button>
      ) : null}
      <span className="tabular">{q.number}.</span>
      <span>
        {q.text}
        {changed && old && <span className="mt-0.5 block text-xs text-fg-muted line-through">{old.text}</span>}
        {added && <span className="ml-2 text-2xs font-semibold uppercase text-success">new</span>}
      </span>
      <span className="text-right tabular">({q.marks})</span>
    </motion.li>
  );
}
