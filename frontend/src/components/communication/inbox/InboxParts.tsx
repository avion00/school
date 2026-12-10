import { principalContactId } from "@/mocks/schools";
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Check, CheckCheck, CheckCircle2, Clock, GraduationCap, PanelRight, Phone, Plus, RotateCcw, Sparkles, Trophy, UserPlus, Wallet } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import { AiSuggestionBox, ChannelChip } from "@/components/communication/CommBits";
import { ChatComposer, ToolButton } from "@/components/communication/inbox/ChatComposer";
import { TAG, clock, dayDate, fmtCount, inboxTime } from "@/components/communication/meta";
import { RingChart } from "@/components/charts/RingChart";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dropdown } from "@/components/ui/Dropdown";
import { iconButtonVariants } from "@/components/ui/icon-button";
import { ListSkeleton } from "@/components/ui/ListItem";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  useAssign,
  useConversation,
  useConversationContext,
  useInboxTeachers,
  useMarkRead,
  useReply,
  useResolve,
  useSetTags,
  useTemplates,
  useThread,
} from "@/hooks/communication/useCommunication";
import { renderTemplate } from "@/lib/communication/templates";
import { hoursBetween } from "@/lib/communication/time";
import { formatMoney } from "@/lib/format";
import { highlightFlash, listItemIn, suggestionIn } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { aiService } from "@/services/aiService";
import type { Conversation, ConversationMessage, ConversationTag } from "@/types/communication";
import { schoolName } from "@/services/branding";

/* ── Conversation list ────────────────────────────────────────────────── */

/** Conversations: arrow keys move, Enter opens. New messages slide in with a soft highlight. */
export function ConversationList({ list, selected, now, onOpen, fresh }: { list: Conversation[]; selected: string | null; now: string; onOpen: (id: string) => void; fresh: Set<string> }) {
  const ref = useRef<HTMLUListElement>(null);
  const onKey = (e: KeyboardEvent<HTMLUListElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const items = [...(ref.current?.querySelectorAll<HTMLButtonElement>("button[data-conv]") ?? [])];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    e.preventDefault();
    items[Math.max(0, Math.min(items.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))]?.focus();
  };
  return (
    <ul ref={ref} onKeyDown={onKey} aria-label="Conversations" className="space-y-1">
      <AnimatePresence initial={false}>
        {list.map((c) => (
          <motion.li key={c.id} layout="position" variants={listItemIn} initial="hidden" animate="show" exit="exit" className="relative">
            {fresh.has(c.id) && <motion.span variants={highlightFlash} initial="hidden" animate="show" aria-hidden className="pointer-events-none absolute inset-0 rounded-tile bg-primary/10" />}
            <button
              type="button"
              data-conv
              onClick={() => onOpen(c.id)}
              aria-current={c.id === selected || undefined}
              className={cn(
                "relative flex w-full items-start gap-3 rounded-tile p-3 text-left transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                c.id === selected ? "bg-primary-soft" : "hover:bg-surface-muted",
              )}
            >
              <PersonAvatar name={c.parentName} size="md" />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-2">
                  <span className={cn("min-w-0 flex-1 truncate text-sm", c.unread ? "font-semibold text-fg" : "font-medium text-fg")}>{c.parentName}</span>
                  <span className="shrink-0 text-2xs text-fg-muted">{inboxTime(c.lastMessageAt, now)}</span>
                </span>
                <span className="mt-0.5 flex items-center gap-2">
                  <span className={cn("min-w-0 flex-1 truncate text-xs", c.unread ? "text-fg" : "text-fg-muted")}>{c.lastMessage}</span>
                  {(c.unread > 0 || c.urgent) && <span className={cn("h-2 w-2 shrink-0 rounded-pill", c.urgent ? "bg-urgent" : "bg-primary")} aria-hidden />}
                </span>
                <span className="mt-1.5 flex flex-wrap items-center gap-1">
                  <span className="mr-0.5 text-2xs font-medium text-fg-muted">
                    {c.studentName.split(" ")[0]} · {c.classLabel}
                  </span>
                  {c.tags.slice(0, 2).map((t) => (
                    <StatusChip key={t} tone={TAG[t].tone}>
                      {TAG[t].label}
                    </StatusChip>
                  ))}
                  {c.urgent && <StatusChip tone="urgent">Urgent</StatusChip>}
                  {c.status === "resolved" && <StatusChip tone="success">Resolved</StatusChip>}
                </span>
                <span className="sr-only">{c.unread ? `${c.unread} unread` : ""}</span>
              </span>
            </button>
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}

/* ── Chat ─────────────────────────────────────────────────────────────── */

const dayKey = (at: string, now: string) => (at.slice(0, 10) === now.slice(0, 10) ? "Today" : hoursBetween(at.slice(0, 10) + "T00:00:00", now.slice(0, 10) + "T00:00:00") === 24 ? "Yesterday" : dayDate(at));

export function ChatPanel({ id, now, onBack, details }: { id: string; now: string; onBack?: () => void; details?: { open: boolean; toggle: () => void } }) {
  const conv = useConversation(id);
  const thread = useThread(id);
  const markRead = useMarkRead();
  const reply = useReply();
  const assign = useAssign();
  const resolve = useResolve();
  const teachers = useInboxTeachers();
  const templates = useTemplates({ source: "all" });
  const [text, setText] = useState("");
  const [ai, setAi] = useState<{ open: boolean; loading: boolean; text: string }>({ open: false, loading: false, text: "" });
  const input = useRef<HTMLTextAreaElement>(null);
  const c = conv.data;

  useEffect(() => {
    if (c && c.unread > 0) markRead.mutate(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, c?.unread]);
  useEffect(() => {
    setText("");
    setAi({ open: false, loading: false, text: "" });
  }, [id]);

  // Newest message in view. Only the message box scrolls, never the page around it.
  const [log, setLog] = useState<HTMLDivElement | null>(null);
  const messages = thread.data ?? [];
  // Whose messages are on screen (the previous chat stays up while the next loads).
  const showing = messages[0]?.conversationId ?? id;
  const last = messages[messages.length - 1];
  const scrolled = useRef("");
  const atEnd = useRef(true);
  useLayoutEffect(() => {
    if (!log || !last) return;
    if (scrolled.current !== showing) {
      scrolled.current = showing;
      atEnd.current = true;
      log.scrollTop = log.scrollHeight;
    } else if (atEnd.current || last.from === "staff") {
      // Someone reading older messages isn't pulled down by an incoming one.
      log.scrollTo?.({ top: log.scrollHeight, behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [log, showing, last?.id]);
  // A suggestion, a longer draft or bigger text changes the sizes: stay at the end.
  const [content, setContent] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!log || typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(() => {
      if (atEnd.current) log.scrollTop = log.scrollHeight;
    });
    watch.observe(log);
    if (content) watch.observe(content);
    return () => watch.disconnect();
  }, [log, content]);

  const longest = messages.filter((m) => m.from === "parent").reduce<ConversationMessage | null>((a, m) => (!a || m.body.length >= a.body.length ? m : a), null);
  const summary = useQuery({ queryKey: ["comm", "summary", longest?.id], queryFn: () => aiService.summarizeMessage(longest!.body), enabled: !!longest && longest.body.length > 120, staleTime: Infinity });

  const suggest = async () => {
    if (!c) return;
    setAi({ open: true, loading: true, text: "" });
    try {
      const r = await aiService.suggestReply({ parentName: c.parentName, studentName: c.studentName, lastMessage: [...messages].reverse().find((m) => m.from === "parent")?.body ?? c.lastMessage, tags: c.tags });
      setAi({ open: true, loading: false, text: r });
    } catch {
      setAi({ open: false, loading: false, text: "" });
      toast.error("The AI assistant didn't answer. Try again.");
    }
  };
  const send = () => {
    if (!text.trim() || reply.isPending) return;
    reply.mutate({ id, body: text }, { onSuccess: () => setText("") });
  };

  if (!c) return <Skeleton className="h-full min-h-0 w-full rounded-card" />;

  const resolved = c.status === "resolved";
  const assignee = c.assigneeName?.replace(/^(Mr|Ms|Mrs|Dr)\.? /, "");

  return (
    <Card className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden p-0">
      <header className="flex items-center gap-2 border-b border-border px-3 py-2.5 sm:gap-3 sm:px-4">
        {onBack && <ToolButton icon={ArrowLeft} label="Back to conversations" onClick={onBack} className="-ml-1" />}
        <button
          type="button"
          onClick={details?.toggle}
          disabled={!details}
          title="Student details"
          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-tile text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
        >
          <PersonAvatar name={c.parentName} size="md" />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold leading-snug text-fg">{c.parentName}</span>
            <span className="block truncate text-xs text-fg-muted">
              {c.studentName} · {c.classLabel}
              {assignee && <> · Assigned to {assignee}</>}
            </span>
          </span>
        </button>
        <ChannelChip channel={c.channel} className="hidden shrink-0 sm:inline-flex" />
        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          <Tooltip>
            <TooltipTrigger asChild>
              <a href="tel:" aria-label={`Call ${c.parentName}`} className={iconButtonVariants({ variant: "ghost", size: "sm" })}>
                <Phone aria-hidden />
              </a>
            </TooltipTrigger>
            <TooltipContent>Call</TooltipContent>
          </Tooltip>
          <Dropdown
            label="Assign to"
            className="max-h-72 overflow-y-auto"
            value={c.assigneeId ?? ""}
            onSelect={(v) => assign.mutate({ id, teacherId: v || null }, { onSuccess: () => toast.success("Assigned.") })}
            items={[{ value: principalContactId(), label: "Me (Principal)" }, ...(teachers.data ?? []).map((t) => ({ value: t.id, label: `${t.name}${t.classTeacherOf ? ` · class teacher ${t.classTeacherOf.replace(/^c(\d+)-/, "$1")}` : ""}` }))]}
            trigger={<ToolButton icon={UserPlus} label="Assign to" />}
          />
          {details && <ToolButton icon={PanelRight} label={details.open ? "Hide student details" : "Show student details"} aria-pressed={details.open} onClick={details.toggle} className={cn("hidden sm:inline-flex", details.open && "bg-primary-soft text-primary")} />}
          <Button
            permission="communication.create"
            variant={resolved ? "outline" : "soft"}
            shape="pill"
            size="sm"
            aria-label={resolved ? "Reopen" : "Resolve"}
            loading={resolve.isPending}
            onClick={() => resolve.mutate({ id, resolved: !resolved }, { onSuccess: () => toast.success(resolved ? "Reopened." : "Marked resolved.") })}
          >
            {resolved ? <RotateCcw aria-hidden /> : <Check aria-hidden />}
            <span className="hidden sm:inline">{resolved ? "Reopen" : "Resolve"}</span>
          </Button>
        </div>
      </header>

      {summary.data && (
        <p className="flex items-start gap-2 border-b border-border bg-ai-light px-4 py-2 text-xs text-fg">
          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ai" aria-hidden />
          <span className="line-clamp-2">{summary.data}</span>
        </p>
      )}

      <div
        ref={setLog}
        onScroll={(e) => {
          const el = e.currentTarget;
          atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-surface-muted/40"
        aria-live="polite"
        aria-label="Messages"
      >
        <AsyncContent query={thread} compact skeleton={<div className="p-4"><ListSkeleton rows={3} /></div>}>
          {() => (
            // A short fade between chats; messages sit against the reply box.
            <div key={showing} ref={setContent} className="flex min-h-full flex-col justify-end gap-3 px-3 py-4 animate-in fade-in-50 duration-200 sm:px-5">
              {/* Only messages that arrive while you watch move in. */}
              <AnimatePresence initial={false}>
                {messages.map((m, i) => {
                  const day = dayKey(m.at, now);
                  const mine = m.from === "staff";
                  return (
                    <motion.div key={m.id} variants={suggestionIn} initial="hidden" animate="show" className="space-y-3">
                      {(i === 0 || dayKey(messages[i - 1].at, now) !== day) && (
                        <p className="text-center">
                          <span className="rounded-pill bg-surface px-3 py-1 text-2xs font-medium text-fg-muted ring-1 ring-border">{day}</span>
                        </p>
                      )}
                      <div className={cn("flex items-end gap-2", mine && "flex-row-reverse")}>
                        <PersonAvatar name={m.authorName} size="sm" />
                        <div className={cn("min-w-0 max-w-[min(82%,36rem)] break-words rounded-tile px-3.5 py-2 text-sm", mine ? "rounded-br-none bg-primary-soft text-fg" : "rounded-bl-none bg-surface text-fg shadow-sm ring-1 ring-border")}>
                          <p className="whitespace-pre-line">{m.body}</p>
                          <p className="mt-1 flex items-center justify-end gap-1 text-2xs text-fg-muted">
                            {clock(m.at)}
                            {mine && <CheckCheck className="h-3.5 w-3.5 text-primary" aria-label="Read" />}
                          </p>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          )}
        </AsyncContent>
      </div>

      <div className="space-y-2 border-t border-border p-2.5 sm:p-3">
        <AiSuggestionBox
          open={ai.open}
          loading={ai.loading}
          text={ai.text}
          useLabel="Use"
          onUse={() => {
            setText(ai.text);
            setAi((a) => ({ ...a, open: false }));
            input.current?.focus();
          }}
          onDismiss={() => setAi((a) => ({ ...a, open: false }))}
          className="max-h-48 overflow-y-auto"
        />
        <ChatComposer
          draft={text}
          onDraft={setText}
          onSend={send}
          sending={reply.isPending}
          to={c.parentName}
          inputRef={input}
          onSuggest={suggest}
          templates={(templates.data ?? []).map((t) => ({ value: t.id, label: t.name }))}
          onTemplate={(tid) => {
            const t = templates.data?.find((x) => x.id === tid);
            if (t) setText(renderTemplate(t.body.en ?? "", { student_name: c.studentName, parent_name: c.parentName, class: c.classLabel, school_name: schoolName() }));
          }}
        />
      </div>
    </Card>
  );
}

/* ── Context panel ────────────────────────────────────────────────────── */

const ALL_TAGS = Object.keys(TAG) as ConversationTag[];

export function ContextPanel({ id, now }: { id: string; now: string }) {
  const ctx = useConversationContext(id);
  const conv = useConversation(id);
  const setTags = useSetTags();
  const c = conv.data;
  return (
    <div className="space-y-grid">
      <Card title="Student Profile" icon={GraduationCap}>
        <AsyncContent query={ctx} compact skeleton={<ListSkeleton rows={3} />}>
          {(s) => (
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <PersonAvatar name={s.name} src={s.photoUrl ?? undefined} size="xl" />
                <div>
                  <p className="font-semibold text-fg">{s.name}</p>
                  <p className="text-sm text-fg-muted">Class {s.classLabel}</p>
                  {s.roll && <p className="text-sm text-fg-muted">Roll No: {s.roll}</p>}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 rounded-tile bg-surface-muted p-3 text-sm">
                <div>
                  <p className="text-xs text-fg-muted">Attendance</p>
                  <p className="font-semibold text-fg">{s.attendancePct}%</p>
                </div>
                <div>
                  <p className="text-xs text-fg-muted">Fees</p>
                  <p className={cn("font-semibold", s.feesDue ? "text-danger" : "text-success")}>{s.feesDue ? `${formatMoney(s.feesDue)} due` : "Paid up"}</p>
                </div>
                <div className="col-span-2 flex items-center gap-2 border-t border-border pt-2">
                  <Trophy className="h-4 w-4 text-ai" aria-hidden />
                  <span className="text-fg-muted">Last result</span>
                  <span className="ml-auto font-semibold text-fg">GPA {s.gpa.toFixed(1)}</span>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5 [&>*]:flex-1 [&>*]:px-2">
                {s.hasProfile && (
                  <Button asChild variant="outline" size="sm" shape="pill">
                    <Link to={`/students/${s.studentId}`}>Profile</Link>
                  </Button>
                )}
                <Button asChild variant="outline" size="sm" shape="pill">
                  <Link to={`/attendance/students?q=${encodeURIComponent(s.name)}`}>Attendance</Link>
                </Button>
                <Button asChild variant="outline" size="sm" shape="pill">
                  <Link to={`/finance/collect?student=${s.studentId}`}>
                    <Wallet aria-hidden /> Fees
                  </Link>
                </Button>
              </div>
            </div>
          )}
        </AsyncContent>
      </Card>

      {c && (
        <Card title="Conversation Tags" icon={CheckCircle2}>
          <div className="flex flex-wrap items-center gap-1.5">
            {c.tags.map((t) => (
              <button key={t} type="button" onClick={() => setTags.mutate({ id, tags: c.tags.filter((x) => x !== t) })} aria-label={`Remove tag ${TAG[t].label}`} className="rounded-pill focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
                <StatusChip tone={TAG[t].tone} size="md">
                  {TAG[t].label} ×
                </StatusChip>
              </button>
            ))}
            <Dropdown
              label="Add tag"
              onSelect={(t) => setTags.mutate({ id, tags: [...c.tags, t as ConversationTag] })}
              items={ALL_TAGS.filter((t) => !c.tags.includes(t)).map((t) => ({ value: t, label: TAG[t].label }))}
              trigger={
                <Button variant="outline" size="icon" shape="pill" aria-label="Add tag" className="h-7 w-7">
                  <Plus aria-hidden />
                </Button>
              }
            />
          </div>
          <p className="mt-4 text-sm font-medium text-fg">Assigned</p>
          {c.assigneeName ? (
            <div className="mt-2 flex items-center gap-2">
              <PersonAvatar name={c.assigneeName} size="md" />
              <span className="text-sm text-fg">{c.assigneeName}</span>
            </div>
          ) : (
            <p className="mt-1 text-sm text-fg-muted">Nobody yet — use “Assign to”.</p>
          )}
        </Card>
      )}

      {c && <SlaCard c={c} now={now} />}
    </div>
  );
}

function SlaCard({ c, now }: { c: Conversation; now: string }) {
  const target = 4;
  if (!c.slaDueAt) {
    return (
      <Card title="Response Time Target" icon={Clock}>
        <p className="text-sm text-fg-muted">{target} hrs · {c.status === "resolved" ? "resolved" : "replied"} ✓</p>
      </Card>
    );
  }
  const left = hoursBetween(now, c.slaDueAt);
  const pct = Math.max(0, Math.min(100, (left / target) * 100));
  const label = left <= 0 ? `${fmtCount(Math.ceil(-left))}h overdue` : `${Math.floor(left)}h ${Math.round((left % 1) * 60)}m left`;
  return (
    <Card title="Response Time Target" icon={Clock}>
      <div className="flex items-center justify-between gap-3">
        <p className={cn("text-sm", left <= 0 ? "font-semibold text-danger" : "text-fg")}>
          {target} hrs · {label}
        </p>
        <RingChart value={pct} label={`Response time: ${label}`} size="sm" tone={left <= 0 ? "danger" : left < 1 ? "warning" : "success"} />
      </div>
    </Card>
  );
}
