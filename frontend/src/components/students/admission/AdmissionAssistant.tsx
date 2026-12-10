import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertCircle, ArrowUp, CalendarDays, Check, CheckCircle2, Circle, CornerDownLeft, MessageSquare, Pencil, RotateCcw, SkipForward, Sparkles, UserRound } from "lucide-react";
import { useWatch, type UseFormReturn } from "react-hook-form";
import { toast } from "sonner";

import { AiText } from "@/components/ai/AiBits";
import { Button } from "@/components/ui/button";
import { CalendarPopover } from "@/components/ui/CalendarPopover";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { fieldControlClass } from "@/components/ui/input";
import { PhotoUpload } from "@/components/ui/PhotoUpload";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { useSections } from "@/hooks/academics";
import { useFormat } from "@/hooks/useFormat";
import { DURATION, EASE_OUT } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { DEMO_SCHOOLS, profileOf } from "@/mocks/schools";
import { schoolNow } from "@/services/clock";
import type { AcademicOptions } from "@/types/student";

import {
  answerFor,
  applicable,
  choicesFor,
  DONE,
  isOptional,
  isSkip,
  isUndo,
  nextQuestion,
  promptFor,
  QUESTIONS,
  suggestion,
  summaryGroups,
  type AssistantCtx,
  type Choice,
} from "./admissionChat";
import { DocumentSlots } from "./DocumentSlots";
import { studentFormSchema, type StudentFormValues } from "./studentFormSchema";

type Msg = { id: number; role: "ai" | "me"; text: string; tone?: "error" | "done"; image?: string };
type Step = { q: number; id: string; prev: Partial<StudentFormValues>; msgCount: number; wasAnswered: boolean };

const THINK_MS = 520;
const ACKS = ["Got it.", "Perfect.", "Thanks!", "Great.", "Noted.", "Lovely."];

/** First names from every demo school, so the gender suggestion has something to go on. */
function knownNames(): AssistantCtx["names"] {
  const boys = new Set<string>();
  const girls = new Set<string>();
  for (const s of DEMO_SCHOOLS) {
    try {
      const p = profileOf(s.id);
      p.boyNames.forEach((n) => boys.add(n));
      p.girlNames.forEach((n) => girls.add(n));
    } catch {
      /* a school without a seed profile */
    }
  }
  return { boys, girls };
}

let seq = 0;
const msg = (role: Msg["role"], text: string, extra: Partial<Msg> = {}): Msg => ({ id: ++seq, role, text, ...extra });

function AiAvatar({ tone, className }: { tone?: Msg["tone"]; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid h-8 w-8 shrink-0 place-items-center rounded-pill shadow-sm",
        tone === "done" ? "bg-success text-primary-foreground" : "bg-ai-solid text-ai-foreground",
        className,
      )}
    >
      {tone === "done" ? <Check className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
    </span>
  );
}

/**
 * "Admit with AI": a chat that walks through every admission field, suggests
 * answers and writes each one straight into the form. The live summary on the
 * right shows what's in, what's missing and what needs fixing; click a row to
 * change it. Rule-based today; `answerFor` is where a model would plug in.
 */
export function AdmissionAssistant({
  open,
  onOpenChange,
  form,
  academics,
  onReview,
  onComplete,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  form: UseFormReturn<StudentFormValues>;
  academics: AcademicOptions | undefined;
  /** Close and look over the form. */
  onReview: () => void;
  /** Close and submit the admission. */
  onComplete: () => void;
}) {
  const reduce = useReducedMotion();
  const format = useFormat();
  const names = useMemo(knownNames, []);
  const live = useSections().data;
  useWatch({ control: form.control }); // re-render as the form changes
  const [messages, setMessages] = useState<Msg[]>([]);
  const [current, setCurrent] = useState<number | null>(null);
  const [answered, setAnswered] = useState<ReadonlySet<string>>(new Set());
  const [history, setHistory] = useState<Step[]>([]);
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState("");
  const [calendar, setCalendar] = useState(false);
  const [view, setView] = useState<"chat" | "summary">("chat");
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const calRef = useRef<HTMLButtonElement>(null);
  const timer = useRef<number>();
  const count = useRef(0);
  count.current = messages.length;

  const ctx = useCallback((): AssistantCtx => {
    const free = new Map((live ?? []).map((s) => [s.id, s.capacity - s.students]));
    return {
      values: form.getValues(),
      years: academics?.years ?? [],
      classes: academics?.classes ?? [],
      sections: (academics?.sections ?? []).map((s) => ({ ...s, free: free.get(s.id) })),
      names,
      today: schoolNow(),
    };
  }, [form, academics, live, names]);

  const c = ctx();
  const done = current === -1;
  const q = current !== null && current >= 0 ? QUESTIONS[current] : undefined;
  const choices: Choice[] = q ? choicesFor(q, c) : [];
  const rec = q ? suggestion(q, c) : undefined;
  const optional = q ? isOptional(q, c) : false;
  const steps = applicable(c);
  const answeredCount = steps.filter((s) => answered.has(s.id)).length;

  // Schema problems per field, for the summary's ✓ / ! marks.
  const parsed = studentFormSchema.safeParse(c.values);
  const issues = new Map<string, string>();
  if (!parsed.success) for (const i of parsed.error.issues) if (!issues.has(String(i.path[0]))) issues.set(String(i.path[0]), i.message);

  const focusInput = () => window.setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 40);

  /** Shows question `i` (or the wrap-up when -1) after a short typing beat. */
  const present = useCallback(
    (i: number, lead: Msg[] = [], prefix = "") => {
      setTyping(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(
        () => {
          const cx = ctx();
          let next: Msg;
          if (i < 0) {
            const name = [cx.values.firstName, cx.values.lastName].filter(Boolean).join(" ") || "The student";
            const ok = studentFormSchema.safeParse(cx.values).success;
            next = msg(
              "ai",
              ok
                ? `That's everything! **${name}**'s admission is ready. Check the summary, then complete the admission or open the form to review.`
                : "We're nearly there. A few details still need attention: they're marked in the summary. Click one to fix it.",
              { tone: ok ? "done" : "error" },
            );
          } else next = msg("ai", `${prefix ? `${prefix} ` : ""}${promptFor(QUESTIONS[i], cx)}`);
          setMessages((m) => [...m, ...lead, next]);
          setCurrent(i);
          setTyping(false);
          window.setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 40);
        },
        reduce ? 0 : THINK_MS,
      );
    },
    [ctx, reduce],
  );

  // First open: greet and start. Re-open: carry on where we were.
  useEffect(() => {
    if (!open) return;
    if (current === null) {
      setMessages([
        msg("ai", "Hi! I'm your admission assistant. I'll ask one question at a time and fill in the form as we go. Pick a suggestion, type naturally, or say **back** to change an answer."),
      ]);
      present(nextQuestion(ctx(), 0, answered));
    } else focusInput();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run on open only
  }, [open]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: reduce ? "auto" : "smooth" });
  }, [messages, typing, current, reduce]);

  const markAnswered = (id: string, yes: boolean) =>
    setAnswered((s) => {
      const n = new Set(s);
      if (yes) n.add(id);
      else n.delete(id);
      return n;
    });

  const undo = () => {
    const last = history[history.length - 1];
    if (!last || typing) return;
    for (const [k, v] of Object.entries(last.prev)) form.setValue(k as keyof StudentFormValues, v as never, { shouldDirty: true });
    setHistory((h) => h.slice(0, -1));
    markAnswered(last.id, last.wasAnswered);
    setMessages((m) => m.slice(0, last.msgCount));
    setCurrent(last.q);
    setDraft("");
    focusInput();
  };

  /** Re-ask a question from the summary. */
  const jumpTo = (id: string) => {
    const i = QUESTIONS.findIndex((x) => x.id === id);
    if (i < 0 || typing || QUESTIONS[i].skip?.(ctx())) return;
    setView("chat");
    markAnswered(id, false);
    setMessages((m) => [...m, msg("me", `Change ${QUESTIONS[i].label.toLowerCase()}`)]);
    present(i, [], "Sure.");
  };

  const send = (raw: string, label?: string, image?: string) => {
    const text = raw.trim();
    if (!q || current === null || typing || !text) return;
    if (isUndo(text)) return undo();
    const cx = ctx();
    const before = count.current;
    const was = answered.has(q.id);
    setDraft("");

    if (isSkip(text)) {
      if (!optional) {
        setMessages((m) => [...m, msg("me", label ?? text)]);
        present(current, [], "I need this one for the admission, sorry.");
        return;
      }
      setMessages((m) => [...m, msg("me", "Skip for now")]);
      setHistory((h) => [...h, { q: current, id: q.id, prev: {}, msgCount: before, wasAnswered: was }]);
      const nextAnswered = new Set(answered).add(q.id);
      setAnswered(nextAnswered);
      present(nextQuestion(cx, current + 1, nextAnswered), [], "No problem.");
      return;
    }

    const res = answerFor(q, text, cx);
    setMessages((m) => [...m, msg("me", label ?? text, { image })]);
    if (!res.ok) {
      setTyping(true);
      timer.current = window.setTimeout(
        () => {
          setMessages((m) => [...m, msg("ai", res.error, { tone: "error" })]);
          setTyping(false);
          focusInput();
        },
        reduce ? 0 : THINK_MS,
      );
      return;
    }
    const now = form.getValues();
    const prev: Partial<StudentFormValues> = {};
    for (const [k, v] of Object.entries(res.patch)) {
      const key = k as keyof StudentFormValues;
      (prev as Record<string, unknown>)[key] = now[key];
      form.setValue(key, v as never, { shouldDirty: true, shouldValidate: !!form.formState.errors[key] });
    }
    setHistory((h) => [...h, { q: current, id: q.id, prev, msgCount: before, wasAnswered: was }]);
    const nextAnswered = new Set(answered).add(q.id);
    setAnswered(nextAnswered);
    const lead = res.ack ? [msg("ai", res.ack)] : [];
    present(nextQuestion(ctx(), current + 1, nextAnswered), lead, res.ack ? "" : ACKS[before % ACKS.length]);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (draft.trim()) send(draft);
    else if (rec) send(rec.value, rec.label);
  };

  const complete = () => {
    if (!parsed.success) {
      toast.error("A few details still need fixing.", { description: "They're marked in the summary." });
      setView("summary");
      return;
    }
    onComplete();
  };

  const last = messages[messages.length - 1];
  const name = [c.values.firstName, c.values.lastName].filter(Boolean).join(" ");
  const pct = steps.length ? Math.round((answeredCount / steps.length) * 100) : 0;
  const settled = !typing && !!q && last?.role === "ai";

  /* ── Chat ───────────────────────────────────────────────────────── */

  const chat = (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto" aria-live="polite">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-2 px-4 py-6 sm:px-6">
          <p className="mb-2 self-center rounded-pill bg-surface-muted px-3 py-1 text-xs text-fg-muted">Today</p>
          <AnimatePresence initial={false}>
            {messages.map((m, i) => {
              const firstInGroup = messages[i - 1]?.role !== m.role;
              return (
                <motion.div
                  key={m.id}
                  initial={reduce ? false : { opacity: 0, y: 10, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, transition: { duration: DURATION.fast } }}
                  transition={{ duration: DURATION.normal, ease: EASE_OUT }}
                  className={cn("flex gap-3", m.role === "me" ? "justify-end" : "justify-start", firstInGroup && i > 0 && "mt-3")}
                >
                  {m.role === "ai" && (firstInGroup ? <AiAvatar tone={m.tone} /> : <span className="w-8 shrink-0" aria-hidden />)}
                  <div
                    className={cn(
                      "max-w-[min(32rem,85%)] text-[0.9375rem] leading-relaxed",
                      m.image ? "overflow-hidden rounded-card rounded-br-md bg-primary p-1" : "rounded-card px-4 py-2.5",
                      !m.image && m.role === "me" && "rounded-br-md bg-primary text-primary-foreground",
                      m.role === "ai" && !m.tone && "rounded-tl-md bg-surface-muted text-fg",
                      m.role === "ai" && m.tone === "error" && "flex items-start gap-2 rounded-tl-md border border-warning/30 bg-warning-soft text-fg",
                      m.role === "ai" && m.tone === "done" && "rounded-tl-md border border-success/30 bg-success-soft text-fg",
                    )}
                  >
                    {m.image ? (
                      <>
                        <img src={m.image} alt="Uploaded photo" className="h-28 w-28 rounded-tile object-cover" />
                        <span className="sr-only">{m.text}</span>
                      </>
                    ) : m.role === "ai" ? (
                      <>
                        {m.tone === "error" && <AlertCircle className="mt-1 h-4 w-4 shrink-0 text-warning" aria-hidden />}
                        <AiText text={m.text} />
                      </>
                    ) : (
                      m.text
                    )}
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>

          {typing && (
            <div className="mt-3 flex items-center gap-3" role="status" aria-label="Assistant is typing">
              <AiAvatar />
              <span className="flex gap-1 rounded-card rounded-tl-md bg-surface-muted px-4 py-3.5">
                {[0, 1, 2].map((i) => (
                  <motion.span
                    key={i}
                    className="h-1.5 w-1.5 rounded-pill bg-fg-muted"
                    animate={reduce ? undefined : { opacity: [0.35, 1, 0.35], y: [0, -2, 0] }}
                    transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }}
                  />
                ))}
              </span>
            </div>
          )}

          <div className="mt-2 space-y-3">
            {settled && (q.kind === "photo" || q.kind === "documents") && (
              <motion.div
                key={`w-${current}-${messages.length}`}
                initial={reduce ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: DURATION.normal, ease: EASE_OUT }}
                className="ml-11 max-w-md rounded-card border border-border bg-surface p-4 shadow-card"
              >
                {q.kind === "photo" ? (
                  <PhotoUpload
                    value={c.values.photo}
                    onChange={(p) => {
                      form.setValue("photo", p, { shouldDirty: true });
                      if (p?.file) send(DONE, "Here's the photo", URL.createObjectURL(p.file));
                    }}
                    onError={(m) => toast.error(m)}
                  />
                ) : (
                  <DocumentSlots variant="list" docs={c.values.documents} onChange={(d) => form.setValue("documents", d, { shouldDirty: true })} />
                )}
              </motion.div>
            )}

            {settled && choices.length > 0 && (
              <motion.div
                key={`c-${current}-${messages.length}`}
                initial={reduce ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: DURATION.normal, ease: EASE_OUT, delay: 0.06 }}
                className="ml-11 flex flex-wrap gap-2"
                role="group"
                aria-label="Suggested answers"
              >
                {choices.map((ch) => (
                  <button
                    key={ch.value}
                    type="button"
                    onClick={() => send(ch.value, ch.label)}
                    className={cn(
                      "inline-flex min-h-9 items-center gap-1.5 rounded-pill border px-3.5 py-1.5 text-sm font-medium",
                      "transition-[background-color,border-color,transform,box-shadow] duration-fast hover:-translate-y-px active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ai/50",
                      ch.recommended ? "border-ai/40 bg-ai-light text-ai shadow-sm hover:shadow-md" : "border-border bg-surface text-fg hover:border-fg/20 hover:bg-surface-muted",
                    )}
                  >
                    {ch.recommended && <Sparkles className="h-3.5 w-3.5" aria-hidden />}
                    {ch.label}
                    {ch.hint && <span className={cn("text-xs font-normal", ch.recommended ? "text-ai/80" : "text-fg-muted")}>{ch.hint}</span>}
                    {ch.recommended && <span className="sr-only">(suggested)</span>}
                  </button>
                ))}
              </motion.div>
            )}

            {done && !typing && (
              <motion.div initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="ml-11 flex flex-wrap gap-2">
                <Button shape="pill" onClick={complete}>
                  <Check aria-hidden />
                  Complete admission
                </Button>
                <Button variant="outline" shape="pill" onClick={onReview}>
                  Review in form
                </Button>
              </motion.div>
            )}
          </div>
        </div>
      </div>

      <div className="shrink-0 border-t border-border bg-surface px-4 py-3 sm:px-6">
        <form onSubmit={submit} className="mx-auto w-full max-w-2xl space-y-2">
          <div className="flex items-center gap-2">
            <label htmlFor="admission-ai-input" className="sr-only">
              Your answer
            </label>
            <div className="relative min-w-0 flex-1">
              <input
                id="admission-ai-input"
                ref={inputRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={done ? "All done. Click a summary row to change something." : rec ? "Type an answer, or press Enter for the suggestion" : (q?.placeholder ?? "Type your answer")}
                inputMode={q?.kind === "tel" || q?.kind === "number" ? "numeric" : q?.kind === "email" ? "email" : "text"}
                autoComplete="off"
                disabled={!q}
                className={cn(fieldControlClass, "h-12 w-full rounded-pill pl-5", q?.kind === "date" ? "pr-12" : "pr-5")}
              />
              {q?.kind === "date" && (
                <>
                  <button
                    ref={calRef}
                    type="button"
                    aria-label="Pick from calendar"
                    onClick={() => setCalendar((o) => !o)}
                    className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-pill text-fg-muted transition-colors duration-fast hover:bg-surface-muted hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                  >
                    <CalendarDays className="h-4 w-4" aria-hidden />
                  </button>
                  <CalendarPopover
                    anchor={calRef}
                    open={calendar}
                    onClose={() => setCalendar(false)}
                    max={q.id === "dob" ? new Date().toISOString().slice(0, 10) : undefined}
                    label={q.label}
                    openTo={q.id === "dob" ? `${new Date().getFullYear() - 10}-01-01` : undefined}
                    onSelect={(iso) => {
                      setCalendar(false);
                      send(iso, format.date(iso));
                    }}
                  />
                </>
              )}
            </div>
            <Button type="submit" variant="ai" size="icon" shape="pill" className="h-12 w-12" aria-label="Send" disabled={typing || !q || (!draft.trim() && !rec)}>
              <ArrowUp aria-hidden />
            </Button>
          </div>
          <div className="flex min-h-7 items-center gap-1 text-xs text-fg-muted">
            <Button type="button" variant="ghost" size="xs" shape="pill" onClick={undo} disabled={!history.length || typing}>
              <RotateCcw aria-hidden />
              Undo
            </Button>
            {q && optional && (
              <Button type="button" variant="ghost" size="xs" shape="pill" onClick={() => send("skip")} disabled={typing}>
                <SkipForward aria-hidden />
                Skip
              </Button>
            )}
            {rec && !draft.trim() && !typing && (
              <span className="ml-auto flex min-w-0 items-center gap-1.5">
                <kbd className="inline-flex items-center gap-1 rounded-control border border-border bg-surface-muted px-1.5 py-0.5 font-sans text-2xs">
                  <CornerDownLeft className="h-3 w-3" aria-hidden />
                  Enter
                </kbd>
                <span className="truncate">to accept {rec.label}</span>
              </span>
            )}
          </div>
        </form>
      </div>
    </div>
  );

  /* ── Live summary ───────────────────────────────────────────────── */

  const summary = (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-3 border-b border-border px-5 py-4">
        {c.values.photo?.url ? (
          <img src={c.values.photo.url} alt="" className="h-12 w-12 rounded-pill object-cover ring-2 ring-surface" />
        ) : (
          <span className="grid h-12 w-12 place-items-center rounded-pill bg-surface text-fg-muted ring-1 ring-border">
            <UserRound className="h-5 w-5" aria-hidden />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className={cn("truncate font-semibold", name ? "text-fg" : "text-fg-muted")}>{name || "New student"}</p>
          <p className="text-xs text-fg-muted">{parsed.success ? "Ready to admit" : `${issues.size} ${issues.size === 1 ? "detail" : "details"} to go`}</p>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
        {summaryGroups(c, (iso) => format.date(iso)).map((g) => (
          <section key={g.title} className="mb-2" aria-label={g.title}>
            <h3 className="px-2 pb-1 pt-2 text-2xs font-semibold uppercase tracking-wider text-fg-muted">{g.title}</h3>
            <ul>
              {g.rows.map((r) => {
                const err = r.value ? r.fields.map((f) => issues.get(f)).find(Boolean) : undefined;
                const isNow = q?.id === r.q;
                const state = err ? "error" : r.value ? "ok" : r.required ? "needed" : answered.has(r.q) ? "skipped" : "empty";
                return (
                  <li key={r.q}>
                    <button
                      type="button"
                      onClick={() => jumpTo(r.q)}
                      className={cn(
                        "group flex w-full items-start gap-2.5 rounded-tile px-2 py-2 text-left transition-colors duration-fast hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                        isNow && "bg-surface shadow-sm ring-1 ring-ai/30",
                      )}
                    >
                      <span className="mt-0.5 shrink-0" aria-hidden>
                        {state === "ok" ? (
                          <CheckCircle2 className="h-4 w-4 text-success" />
                        ) : state === "error" ? (
                          <AlertCircle className="h-4 w-4 text-danger" />
                        ) : (
                          <Circle className={cn("h-4 w-4", state === "needed" ? "text-warning" : "text-border")} />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className="text-xs text-fg-muted">{r.label}</span>
                          {isNow ? (
                            <span className="text-2xs font-medium text-ai">Asking now</span>
                          ) : (
                            <Pencil className="h-3 w-3 text-fg-muted opacity-0 transition-opacity duration-fast group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden />
                          )}
                        </span>
                        <span
                          className={cn(
                            "block break-words text-sm",
                            (state === "ok" || state === "error") && "font-medium text-fg",
                            state === "needed" && "text-warning",
                            (state === "skipped" || state === "empty") && "text-fg-muted",
                          )}
                        >
                          {r.value ?? (state === "needed" ? "Required" : state === "skipped" ? "Skipped" : "Not yet")}
                        </span>
                        {err && <span className="mt-0.5 block text-xs text-danger">{err}</span>}
                        <span className="sr-only">Change {r.label}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      <div className="space-y-2 border-t border-border p-4">
        <Button shape="pill" className="w-full" onClick={complete} disabled={!parsed.success}>
          <Check aria-hidden />
          Complete admission
        </Button>
        <Button variant="ghost" shape="pill" className="w-full" onClick={onReview}>
          Review in form
        </Button>
      </div>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex h-[min(54rem,calc(100dvh-2rem))] w-[calc(100vw-2rem)] max-w-6xl flex-col gap-0 overflow-hidden rounded-card border-border bg-surface p-0"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          focusInput();
        }}
      >
        <div className="flex shrink-0 items-center gap-4 border-b border-border px-5 py-3.5 pr-14 sm:px-6 sm:pr-14">
          <span className="relative">
            <AiAvatar className="h-10 w-10" />
            <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-pill bg-success ring-2 ring-surface" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <DialogTitle className="truncate text-base font-semibold text-fg">Admission Assistant</DialogTitle>
            <DialogDescription className="truncate text-xs text-fg-muted">Fills in the admission form as you chat</DialogDescription>
          </div>
          <div className="hidden w-48 shrink-0 sm:block">
            <div className="mb-1 flex justify-between text-xs">
              <span className="text-fg-muted">
                {answeredCount} of {steps.length} answered
              </span>
              <span className="font-medium tabular-nums text-fg">{pct}%</span>
            </div>
            <ProgressBar value={pct} size="xs" label={`${answeredCount} of ${steps.length} questions answered`} />
          </div>
          <SegmentedControl
            className="lg:hidden"
            size="sm"
            value={view}
            onChange={(v) => setView(v as "chat" | "summary")}
            ariaLabel="View"
            options={[
              { value: "chat", label: "Chat", icon: MessageSquare },
              { value: "summary", label: "Summary", icon: CheckCircle2 },
            ]}
          />
        </div>

        <div className="flex min-h-0 flex-1">
          <div className={cn("min-h-0 min-w-0 flex-1", view === "chat" ? "flex" : "hidden lg:flex")}>{chat}</div>
          <aside className={cn("min-h-0 w-full flex-col border-l border-border bg-surface-muted/50 lg:flex lg:w-[22rem]", view === "summary" ? "flex" : "hidden")} aria-label="Live summary">
            {summary}
          </aside>
        </div>
      </DialogContent>
    </Dialog>
  );
}
