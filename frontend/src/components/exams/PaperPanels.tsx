import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BarChart3, Check, CheckCircle2, MessageSquare, Paperclip, RotateCcw, Send, ShieldCheck, X } from "lucide-react";

import { formatStamp } from "@/components/exams/meta";
import { PersonAvatar } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { Dropdown } from "@/components/ui/Dropdown";
import { IconButton } from "@/components/ui/icon-button";
import { DURATION, EASE_OUT, listItemIn } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { Difficulty, PaperCheck, PaperComment } from "@/types/exam";

/** Pass / fail rows from the paper check; failed rows jump to their question. */
export function ChecklistCard({ check, onGoTo, className }: { check: PaperCheck; onGoTo: (questionId: string) => void; className?: string }) {
  return (
    <Card title="Paper Checklist" icon={ShieldCheck} className={className}>
      <ul className="space-y-2.5">
        {check.items.map((i) => {
          const mark = (
            <>
              <span className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-pill text-primary-foreground", i.ok ? "bg-success" : "bg-danger")}>
                {i.ok ? <Check className="h-3 w-3" aria-hidden /> : <X className="h-3 w-3" aria-hidden />}
              </span>
              <span className="flex-1 text-left text-fg">
                {i.label}
                <span className="sr-only">{i.ok ? " — passed" : " — needs attention"}</span>
              </span>
            </>
          );
          return (
            <li key={i.id} className="text-sm">
              {i.questionId ? (
                <button type="button" onClick={() => onGoTo(i.questionId as string)} className="flex w-full items-center gap-3 rounded-control hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60" title="Go to the question">
                  {mark}
                </button>
              ) : (
                <span className="flex items-center gap-3">{mark}</span>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

const DIFF: { key: Difficulty; label: string; cls: string }[] = [
  { key: "easy", label: "Easy", cls: "bg-success-soft text-fg" },
  { key: "medium", label: "Medium", cls: "bg-warning-soft text-fg" },
  { key: "hard", label: "Hard", cls: "bg-danger-soft text-fg" },
];

/** One colour per chapter, in order (labels carry the meaning). */
const CHAPTER_FILL = ["bg-series-2", "bg-series-1", "bg-series-3", "bg-series-4", "bg-info", "bg-series-5"];

/** Marks per chapter against the blueprint target (dashed marker), plus the difficulty mix. */
export function BlueprintCard({ check, className }: { check: PaperCheck; className?: string }) {
  return (
    <Card title="Blueprint" icon={BarChart3} className={className}>
      <ul className="space-y-2.5">
        {check.blueprint.map((b, i) => (
          <li key={b.chapterId} className="grid grid-cols-[6rem_minmax(0,1fr)_2.5rem] items-center gap-2.5 text-body">
            <span className="truncate text-fg" title={b.name}>{b.name}</span>
            <span className="relative h-2.5 rounded-pill bg-surface-muted" role="img" aria-label={`${b.name}: ${b.actual}% of marks, target ${b.target}%`}>
              <motion.span className={cn("absolute inset-y-0 left-0 w-full origin-left rounded-pill", CHAPTER_FILL[i % CHAPTER_FILL.length])} initial={{ scaleX: 0 }} animate={{ scaleX: Math.min(1, b.actual / 40) }} transition={{ duration: DURATION.slow, ease: EASE_OUT, delay: i * 0.05 }} />
              <span aria-hidden className="absolute -bottom-1 -top-1 w-0.5 border-l border-dashed border-fg-muted" style={{ left: `${Math.min(100, (b.target / 40) * 100)}%` }} />
            </span>
            <span className="text-right font-semibold tabular text-fg">{b.actual}%</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 border-t border-border pt-2.5 text-sm font-semibold text-fg">Difficulty Mix</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {DIFF.map((d) => (
          <span key={d.key} className={cn("rounded-pill px-2.5 py-1 text-xs font-medium", d.cls)}>
            {d.label} {check.difficulty[d.key]}%
          </span>
        ))}
      </div>
      <p className="sr-only">The dashed line on each bar marks the blueprint target.</p>
    </Card>
  );
}

/**
 * Comments on a paper as a chat: each comment with its replies, reply and
 * resolve actions, and a one-line composer that can pin to a question.
 */
export function CommentThread({
  comments,
  questions,
  highlight,
  onAdd,
  onReply,
  onResolve,
  onGoTo,
  busy,
  className,
}: {
  comments: PaperComment[];
  questions: { id: string; number: number }[];
  highlight?: string | null;
  onAdd: (text: string, questionId: string | null) => void;
  onReply: (commentId: string, text: string) => void;
  onResolve: (commentId: string, resolved: boolean) => void;
  onGoTo: (questionId: string) => void;
  busy?: boolean;
  className?: string;
}) {
  const [text, setText] = useState("");
  const [pin, setPin] = useState("");
  const [replying, setReplying] = useState<string | null>(null);
  const numberOf = new Map(questions.map((q) => [q.id, q.number]));
  const target = replying ? comments.find((c) => c.id === replying) : undefined;
  const action = "rounded-sm text-2xs font-medium text-fg-muted hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60";
  const submit = () => {
    if (!text.trim()) return;
    if (target) onReply(target.id, text);
    else onAdd(text, pin || null);
    setText("");
    setPin("");
    setReplying(null);
  };
  return (
    <Card title="Comments" icon={MessageSquare} className={className} bodyClassName="flex flex-col gap-2.5">
      {comments.length === 0 ? (
        <p className="text-sm text-fg-muted">No comments yet.</p>
      ) : (
        <ol className="max-h-56 space-y-2 overflow-y-auto" aria-live="polite">
          <AnimatePresence initial={false}>
            {comments.map((c) => (
              <motion.li key={c.id} variants={listItemIn} initial="hidden" animate="show" exit="exit">
                <div className="flex items-start gap-2.5">
                  <PersonAvatar name={c.author.name} src={c.author.photoUrl} size="md" />
                  <div className={cn("min-w-0 rounded-tile bg-surface-muted px-3 py-1.5", highlight && c.questionId === highlight && "ring-2 ring-warning")}>
                    <p className="text-xs text-fg-muted">
                      <span className="font-medium text-fg">{c.author.name}</span> · {formatStamp(c.at)}
                      {c.questionId && numberOf.has(c.questionId) && (
                        <button type="button" className="ml-1 font-medium text-primary hover:underline" onClick={() => onGoTo(c.questionId as string)}>
                          · Q{numberOf.get(c.questionId)}
                        </button>
                      )}
                      {c.resolved && <span className="ml-1 text-success">· resolved</span>}
                    </p>
                    <p className="text-sm text-fg">{c.text}</p>
                  </div>
                  <div className="flex flex-col items-start gap-0.5 pt-1">
                    <button type="button" className={action} onClick={() => setReplying(replying === c.id ? null : c.id)}>
                      Reply
                    </button>
                    <button type="button" className={cn(action, "flex items-center gap-1")} onClick={() => onResolve(c.id, !c.resolved)}>
                      {c.resolved ? <RotateCcw className="h-3 w-3" aria-hidden /> : <CheckCircle2 className="h-3 w-3" aria-hidden />}
                      {c.resolved ? "Reopen" : "Resolve"}
                    </button>
                  </div>
                </div>
                {c.replies.map((r) => (
                  <div key={r.id} className="ml-6 mt-1.5 flex items-start gap-2.5">
                    <PersonAvatar name={r.author.name} src={r.author.photoUrl} size="md" />
                    <div className="min-w-0 rounded-tile bg-success-soft px-3 py-1.5">
                      <p className="text-xs text-fg-muted">
                        <span className="font-medium text-fg">{r.author.name.replace(/^(Mr|Ms|Mrs)\.\s+/, "")}</span> · {formatStamp(r.at)}
                      </p>
                      <p className="text-sm text-fg">{r.text}</p>
                    </div>
                  </div>
                ))}
              </motion.li>
            ))}
          </AnimatePresence>
        </ol>
      )}
      <form
        className="mt-auto flex items-center gap-1 rounded-pill border border-border bg-surface py-1 pl-1 pr-1 shadow-sm focus-within:border-primary/50 focus-within:ring-4 focus-within:ring-primary/10"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Dropdown
          label="Pin to a question"
          align="start"
          className="max-h-64 overflow-y-auto"
          value={pin}
          onSelect={setPin}
          items={[{ value: "", label: "No pin" }, ...questions.map((q) => ({ value: q.id, label: `Question ${q.number}` }))]}
          trigger={<IconButton icon={Paperclip} size="sm" label={pin ? `Pinned to question ${numberOf.get(pin)}` : "Pin to a question"} className={cn(pin && "text-primary")} />}
        />
        {(target || pin) && (
          <button type="button" onClick={() => (setReplying(null), setPin(""))} className="flex shrink-0 items-center gap-1 rounded-pill bg-primary-soft px-2 py-0.5 text-2xs font-medium text-primary" aria-label={target ? "Stop replying" : "Remove the pin"}>
            {target ? "Replying" : `Q${numberOf.get(pin)}`}
            <X className="h-3 w-3" aria-hidden />
          </button>
        )}
        <input value={text} onChange={(e) => setText(e.target.value)} aria-label={target ? "Reply" : "Add a comment"} placeholder={target ? "Write a reply…" : "Add a comment…"} className="h-8 min-w-0 flex-1 bg-transparent px-1 text-sm text-fg placeholder:text-fg-muted focus:outline-none" />
        <IconButton icon={Send} type="submit" size="sm" variant="solid" label={target ? "Send reply" : "Send comment"} disabled={busy || !text.trim()} />
      </form>
    </Card>
  );
}
