/**
 * Pieces every help page shares: request rows, the conversation thread, the
 * reply box and the new-request form.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, Building2, Clock, Globe, Lock, Mail, MessageSquareText, Paperclip, Phone, Send, ShieldCheck, Sparkles, Star, UserRound, X } from "lucide-react";

import { ActionDialog } from "@/components/academics/shared";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusChip } from "@/components/ui/StatusChip";
import { Textarea } from "@/components/ui/textarea";
import { useFormat } from "@/hooks/useFormat";
import { DURATION, EASE_OUT } from "@/lib/motion";
import { CATEGORIES_FOR, CATEGORY, CHANNEL, dueLabel, isOpen, PRIORITY, ROLE, STATUS } from "@/lib/support/meta";
import { cn } from "@/lib/utils";
import type { NewTicketInput, SupportCategory, SupportChannel, SupportMessage, SupportPerson, SupportPriority, SupportRole, SupportTicket, SupportTicketRow } from "@/types/support";


/* ── Chips ────────────────────────────────────────────────────────────── */

export function StatusPill({ status, requester }: { status: SupportTicket["status"]; requester?: boolean }) {
  const s = STATUS[status];
  return <StatusChip tone={s.tone}>{requester ? s.requesterLabel : s.label}</StatusChip>;
}

export function PriorityPill({ priority, quiet }: { priority: SupportPriority; quiet?: boolean }) {
  if (quiet && (priority === "normal" || priority === "low")) return null;
  return <StatusChip tone={PRIORITY[priority].tone}>{PRIORITY[priority].label}</StatusChip>;
}

export const RolePill = ({ role }: { role: SupportRole }) => <StatusChip tone={ROLE[role].tone}>{ROLE[role].label}</StatusChip>;

/* ── One request in a list ────────────────────────────────────────────── */

export function TicketRow({
  row,
  onOpen,
  showSchool,
  requester,
  active,
}: {
  row: SupportTicketRow;
  onOpen: () => void;
  showSchool?: boolean;
  /** The requester's own list: no requester column, friendlier words. */
  requester?: boolean;
  active?: boolean;
}) {
  const f = useFormat();
  const open = isOpen(row.status);
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        "group flex w-full items-start gap-3.5 px-5 py-4 text-left transition-colors hover:bg-muted/50 focus-visible:bg-muted/60 focus-visible:outline-none",
        active && "bg-primary-soft/50 hover:bg-primary-soft/60",
      )}
    >
      {requester ? (
        <span className={cn("mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full", open ? "bg-primary-soft text-primary" : "bg-muted text-fg-muted")}>
          <MessageSquareText className="h-[1.125rem] w-[1.125rem]" aria-hidden />
        </span>
      ) : (
        <PersonAvatar name={row.requester.name} src={row.requester.photoUrl ?? undefined} seed={row.requester.role === "visitor" ? false : undefined} size="md" className="mt-0.5 shrink-0" />
      )}
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {!requester && <span className="truncate text-body font-semibold text-fg">{row.requester.name}</span>}
          {!requester && <RolePill role={row.requester.role} />}
          {showSchool && (
            <span className="inline-flex items-center gap-1 text-2xs text-fg-muted">
              <Building2 className="h-3 w-3" aria-hidden />
              {row.schoolName}
            </span>
          )}
          <span className="text-2xs tabular-nums text-fg-muted">{row.number}</span>
        </span>
        <span className={cn("mt-0.5 block truncate text-sm text-fg", requester ? "font-semibold" : "font-medium", !requester && row.awaitingReply && "font-semibold")}>{row.subject}</span>
        <span className="mt-0.5 block truncate text-body text-fg-muted">
          {row.lastFrom !== "requester" && !requester && <span className="text-fg-subtle">You: </span>}
          {row.lastFrom !== "requester" && requester && <span className="font-medium text-fg">{row.lastFrom === "platform" ? "Support" : "School"}: </span>}
          {row.lastMessage}
        </span>
        <span className="mt-2 flex flex-wrap items-center gap-1.5">
          <StatusPill status={row.status} requester={requester} />
          <PriorityPill priority={row.priority} quiet />
          <span className="text-2xs text-fg-muted">{CATEGORY[row.category].label}</span>
          {row.desk === "platform" && !requester && <StatusChip tone="ai">{row.escalated ? "Sent to platform" : "Platform support"}</StatusChip>}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-2 text-right">
        <span className="text-2xs text-fg-muted">{f.relative(row.updatedAt, { short: true })}</span>
        {open && !requester && !row.firstResponseAt && (
          <span className={cn("inline-flex items-center gap-1 text-2xs font-medium", row.overdue ? "text-danger" : "text-fg-muted")}>
            <Clock className="h-3 w-3" aria-hidden />
            {dueLabel(row.dueAt)}
          </span>
        )}
        {open && !requester && row.firstResponseAt && row.awaitingReply && <span className="text-2xs font-medium text-warning">New reply</span>}
        {!requester && row.assignee && <PersonAvatar name={row.assignee.name} size="xs" />}
        {requester && row.replies > 0 && <span className="rounded-pill bg-muted px-2 py-0.5 text-2xs font-medium text-fg-muted">{row.replies} {row.replies === 1 ? "reply" : "replies"}</span>}
      </span>
    </button>
  );
}

/* ── Conversation ─────────────────────────────────────────────────────── */

function Bubble({ message, mine, sideLabel }: { message: SupportMessage; mine: boolean; sideLabel: string }) {
  const f = useFormat();
  if (message.system)
    return (
      <div className="flex items-center gap-3 py-1">
        <span className="h-px flex-1 bg-border" />
        <span className="max-w-[80%] text-center text-2xs text-fg-muted">
          {message.body} · {f.relative(message.at, { short: true })}
        </span>
        <span className="h-px flex-1 bg-border" />
      </div>
    );
  return (
    <div className={cn("flex gap-3", mine && "flex-row-reverse")}>
      <PersonAvatar name={message.author.name} size="sm" className="mt-1 shrink-0" seed={message.author.side === "requester" ? undefined : false} />
      <div className={cn("flex max-w-[78%] flex-col", mine && "items-end")}>
        <p className={cn("mb-1 flex flex-wrap items-center gap-1.5 text-2xs text-fg-muted", mine && "justify-end")}>
          <span className="font-semibold text-fg">{message.author.name}</span>
          <span>{sideLabel}</span>
          <span aria-hidden>·</span>
          <time dateTime={message.at}>{f.dateTime(message.at)}</time>
        </p>
        <div
          className={cn(
            "whitespace-pre-line rounded-2xl px-4 py-2.5 text-body leading-relaxed",
            message.internal ? "border border-dashed border-warning/50 bg-warning-soft text-fg" : mine ? "rounded-tr-md bg-primary text-primary-foreground" : "rounded-tl-md bg-muted text-fg",
          )}
        >
          {message.internal && (
            <span className="mb-1 flex items-center gap-1 text-2xs font-semibold text-warning">
              <Lock className="h-3 w-3" aria-hidden />
              Staff note · not shown to the requester
            </span>
          )}
          {message.body}
        </div>
        {!!message.attachments?.length && (
          <div className={cn("mt-1.5 flex flex-wrap gap-1.5", mine && "justify-end")}>
            {message.attachments.map((a) => (
              <span key={a} className="inline-flex items-center gap-1 rounded-pill border border-border bg-surface px-2.5 py-1 text-2xs text-fg-muted">
                <Paperclip className="h-3 w-3" aria-hidden />
                {a}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * The thread. `viewer` decides which side is "mine" (right, filled):
 * the requester, the school's desk, or platform support.
 */
export function Thread({ ticket, viewer }: { ticket: SupportTicket; viewer: "requester" | "school" | "platform" }) {
  const reduce = useReducedMotion();
  const end = useRef<HTMLDivElement>(null);
  const count = ticket.messages.length;
  // Keep the newest message in view inside the thread's own scroll area (never the page).
  const seen = useRef(0);
  useEffect(() => {
    let box = end.current?.parentElement ?? null;
    while (box && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
    if (box && box !== document.scrollingElement && box.id !== "main-content") box.scrollTo({ top: box.scrollHeight, behavior: seen.current && !reduce ? "smooth" : "auto" });
    seen.current = count;
  }, [count, reduce]);
  const label = (m: SupportMessage) =>
    m.author.side === "requester" ? ROLE[ticket.requester.role].label : m.author.side === "platform" ? "Platform support" : viewer === "requester" ? "School office" : "Help desk";
  return (
    <div className="space-y-5">
      {ticket.messages.map((m, i) => (
        <motion.div key={m.id} initial={reduce || i < count - 1 ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: DURATION.normal, ease: EASE_OUT }}>
          <Bubble message={m} mine={viewer === "requester" ? m.author.side === "requester" : m.author.side === viewer || (viewer === "school" && m.author.side === "school")} sideLabel={label(m)} />
        </motion.div>
      ))}
      <div ref={end} />
    </div>
  );
}

/* ── Reply box ────────────────────────────────────────────────────────── */

export function Composer({
  onSend,
  busy,
  staff,
  quickReplies = [],
  placeholder = "Write a reply…",
  disabled,
}: {
  onSend: (body: string, internal: boolean) => Promise<unknown> | void;
  busy?: boolean;
  /** Staff can switch to a note only staff see. */
  staff?: boolean;
  quickReplies?: string[];
  placeholder?: string;
  disabled?: boolean;
}) {
  const [text, setText] = useState("");
  const [mode, setMode] = useState<"reply" | "note">("reply");
  const internal = staff && mode === "note";
  const send = async () => {
    if (!text.trim()) return;
    try {
      await onSend(text.trim(), !!internal);
      setText("");
    } catch {
      /* the caller shows the error */
    }
  };
  return (
    <div className={cn("rounded-card border bg-surface transition-colors focus-within:border-primary/50", internal ? "border-warning/50 bg-warning-soft/40" : "border-border")}>
      {staff && (
        <div className="flex items-center justify-between gap-2 border-b border-border/70 px-3 py-2">
          <SegmentedControl
            size="xs"
            ariaLabel="Reply or note"
            semantics="radio"
            value={mode}
            onChange={setMode}
            options={[
              { value: "reply", label: "Reply", icon: Send },
              { value: "note", label: "Staff note", icon: Lock, tone: "warning" },
            ]}
          />
          <span className="hidden text-2xs text-fg-muted sm:block">{internal ? "Only staff will see this." : "The requester is told by app and SMS."}</span>
        </div>
      )}
      {quickReplies.length > 0 && !internal && (
        <div className="flex gap-1.5 overflow-x-auto px-3 pt-3 [scrollbar-width:none]">
          {quickReplies.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => setText((t) => (t ? `${t} ${q}` : q))}
              className="inline-flex shrink-0 items-center gap-1 rounded-pill border border-border bg-surface px-2.5 py-1 text-2xs font-medium text-fg-muted transition-colors hover:border-primary/40 hover:text-primary"
            >
              <Sparkles className="h-3 w-3" aria-hidden />
              {q.length > 38 ? `${q.slice(0, 36)}…` : q}
            </button>
          ))}
        </div>
      )}
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void send();
        }}
        rows={3}
        disabled={disabled}
        placeholder={internal ? "Add a note for other staff…" : placeholder}
        aria-label={internal ? "Staff note" : "Reply"}
        className="min-h-[5.5rem] resize-none border-0 bg-transparent shadow-none focus-visible:ring-0"
      />
      <div className="flex items-center justify-between gap-2 px-3 pb-3">
        <span className="text-2xs text-fg-subtle">Ctrl + Enter to send</span>
        <Button size="sm" shape="pill" onClick={() => void send()} disabled={!text.trim() || busy || disabled} variant={internal ? "outline" : "default"}>
          {internal ? <Lock aria-hidden /> : <Send aria-hidden />}
          {internal ? "Add note" : "Send"}
        </Button>
      </div>
    </div>
  );
}

/* ── Requester card ───────────────────────────────────────────────────── */

export function RequesterCard({ person, channel, about }: { person: SupportPerson; channel: SupportChannel; about?: string | null }) {
  const rows = [
    person.phone && { icon: Phone, label: person.phone, href: `tel:${person.phone}` },
    person.email && { icon: Mail, label: person.email, href: `mailto:${person.email}` },
    { icon: Globe, label: `Came in by ${CHANNEL[channel].toLowerCase()}` },
    about && { icon: UserRound, label: `About ${about}` },
  ].filter(Boolean) as { icon: typeof Phone; label: string; href?: string }[];
  return (
    <div>
      <div className="flex items-center gap-3">
        <PersonAvatar name={person.name} src={person.photoUrl ?? undefined} seed={person.role === "visitor" ? false : undefined} size="lg" />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-fg">{person.name}</p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <RolePill role={person.role} />
            {person.detail && <span className="truncate text-2xs text-fg-muted">{person.detail}</span>}
          </div>
        </div>
      </div>
      <ul className="mt-4 space-y-2.5">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center gap-2.5 text-body text-fg-muted">
            <r.icon className="h-4 w-4 shrink-0 text-fg-subtle" aria-hidden />
            {r.href ? (
              <a href={r.href} className="truncate hover:text-primary hover:underline">
                {r.label}
              </a>
            ) : (
              <span className="truncate">{r.label}</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Label / value rows in a side card. */
export function Facts({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="divide-y divide-border/70">
      {rows.map(([k, v]) => (
        <div key={k} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
          <dt className="text-body text-fg-muted">{k}</dt>
          <dd className="min-w-0 truncate text-right text-body font-medium text-fg">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/* ── Rating ───────────────────────────────────────────────────────────── */

export function Stars({ value, onChange, size = "md" }: { value: number; onChange?: (n: number) => void; size?: "sm" | "md" }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div className="flex items-center gap-0.5" role={onChange ? "radiogroup" : undefined} aria-label={onChange ? "Rating" : `${value} out of 5`} onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((n) => {
        const icon = <Star className={cn(size === "sm" ? "h-3.5 w-3.5" : "h-6 w-6", n <= shown ? "fill-warning text-warning" : "text-border")} aria-hidden />;
        return onChange ? (
          <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} star${n > 1 ? "s" : ""}`} onMouseEnter={() => setHover(n)} onClick={() => onChange(n)} className="rounded p-0.5 transition-transform hover:scale-110">
            {icon}
          </button>
        ) : (
          <span key={n}>{icon}</span>
        );
      })}
    </div>
  );
}

const EXAMPLE: Partial<Record<SupportRole, string>> = {
  student: "Can't see my Term 2 marks",
  parent: "Fee receipt for November not received",
  teacher: "Projector in Room 204 not working",
  staff: "Can't open the payroll page",
  visitor: "Admission inquiry for Grade 6",
};

/* ── New request ──────────────────────────────────────────────────────── */

export interface NewRequestPreset {
  category?: SupportCategory;
  subject?: string;
}

/**
 * Raising a request. `role` decides the categories; `desk` lets the office
 * log a call, walk-in or website inquiry for someone else.
 */
export function NewRequestDialog({
  open,
  onClose,
  role,
  preset,
  children: childOptions = [],
  desk,
  platform,
  busy,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  role: SupportRole;
  preset?: NewRequestPreset | null;
  /** Parents: which child it is about. */
  children?: string[];
  /** The office logs it for a caller or visitor. */
  desk?: boolean;
  /** A school admin writing to platform support. */
  platform?: boolean;
  busy?: boolean;
  onSubmit: (input: NewTicketInput) => void;
}) {
  const [forRole, setForRole] = useState<SupportRole>(desk ? "visitor" : role);
  const categories = platform ? (["technical", "billing", "account", "other"] as SupportCategory[]) : CATEGORIES_FOR[desk ? forRole : role];
  const [category, setCategory] = useState<SupportCategory>(preset?.category ?? categories[0]);
  const [subject, setSubject] = useState(preset?.subject ?? "");
  const [body, setBody] = useState("");
  const [priority, setPriority] = useState<SupportPriority>("normal");
  const [about, setAbout] = useState(childOptions[0] ?? "");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [channel, setChannel] = useState<SupportChannel>("phone");
  const [files, setFiles] = useState<string[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const start = desk ? "visitor" : role;
    setForRole(start);
    const cats = platform ? ["technical"] : CATEGORIES_FOR[start];
    setCategory(preset?.category ?? (cats[0] as SupportCategory));
    setSubject(preset?.subject ?? "");
    setBody("");
    setPriority("normal");
    setName("");
    setPhone("");
    setEmail("");
    setFiles([]);
    setChannel("phone");
    setAbout(childOptions[0] ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const valid = subject.trim().length >= 4 && body.trim().length >= 10 && (!desk || (name.trim() && (phone.trim() || email.trim())));
  const hint = useMemo(() => CATEGORY[category].hint, [category]);

  const submit = () =>
    onSubmit({
      subject,
      body,
      category,
      priority: desk || platform ? priority : category === "complaint" ? "high" : "normal",
      about: about || null,
      attachments: files.length ? files : undefined,
      ...(desk && {
        channel,
        requester: { id: "", name: name.trim(), role: forRole, phone: phone.trim() || null, email: email.trim() || null, detail: forRole === "visitor" ? "Prospective parent" : undefined },
      }),
    });

  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      wide
      icon={platform ? ShieldCheck : MessageSquareText}
      title={platform ? "Ask platform support" : desk ? "Log a request" : "New request"}
      description={
        platform
          ? "For problems with the software, your plan or billing. The platform team usually replies within a few hours."
          : desk
            ? "Record a phone call, walk-in or website inquiry so it's tracked like any other request."
            : "Tell the school what you need. You'll get a reply here and by SMS."
      }
      confirm={platform ? "Send to platform" : desk ? "Log request" : "Send request"}
      onConfirm={submit}
      disabled={!valid}
      busy={busy}
    >
      <div className="space-y-4">
        {desk && (
          <>
            <FormField label="Who is asking?">
              <SegmentedControl
                ariaLabel="Who is asking"
                semantics="radio"
                variant="pills"
                size="sm"
                value={forRole}
                onChange={(r) => {
                  setForRole(r);
                  setCategory(CATEGORIES_FOR[r][0]);
                }}
                options={(["visitor", "parent", "student", "teacher"] as SupportRole[]).map((r) => ({ value: r, label: r === "visitor" ? "Visitor / inquiry" : ROLE[r].label }))}
              />
            </FormField>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Name" required>
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" />
              </FormField>
              <FormField label="How they reached you">
                <PremiumSelect value={channel} onChange={(v) => setChannel(v as SupportChannel)} options={(["phone", "walk-in", "email", "website"] as SupportChannel[]).map((c) => ({ value: c, label: CHANNEL[c] }))} />
              </FormField>
              <FormField label="Phone">
                <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98XXXXXXXX" inputMode="tel" />
              </FormField>
              <FormField label="Email">
                <Input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" type="email" />
              </FormField>
            </div>
          </>
        )}

        <FormField label="What is it about?" hint={hint}>
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                aria-pressed={category === c}
                className={cn(
                  "rounded-pill border px-3.5 py-1.5 text-body font-medium transition-colors",
                  category === c ? "border-primary bg-primary-soft text-primary" : "border-border bg-surface text-fg-muted hover:border-primary/40 hover:text-fg",
                )}
              >
                {CATEGORY[c].label}
              </button>
            ))}
          </div>
        </FormField>

        {childOptions.length > 1 && !desk && (
          <FormField label="Which child?">
            <PremiumSelect value={about} onChange={setAbout} options={childOptions.map((c) => ({ value: c, label: c }))} />
          </FormField>
        )}

        <FormField label="Title" required>
          <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={`e.g. ${platform ? "Student import fails at row 214" : (EXAMPLE[desk ? forRole : role] ?? EXAMPLE.parent)}`} maxLength={90} />
        </FormField>
        <FormField label="Details" required hint="What happened, when, and what you've already tried.">
          <Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={5} placeholder="Describe the problem…" />
        </FormField>

        <div className="flex flex-wrap items-end justify-between gap-4">
          {(desk || platform) && (
            <FormField label="Priority">
              <SegmentedControl
                ariaLabel="Priority"
                semantics="radio"
                size="sm"
                value={priority}
                onChange={setPriority}
                options={(["low", "normal", "high", "urgent"] as SupportPriority[]).map((p) => ({ value: p, label: PRIORITY[p].label, tone: p === "urgent" ? "danger" : p === "high" ? "orange" : undefined }))}
              />
            </FormField>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {files.map((f) => (
              <span key={f} className="inline-flex items-center gap-1 rounded-pill border border-border bg-muted/50 py-1 pl-2.5 pr-1 text-2xs text-fg-muted">
                <Paperclip className="h-3 w-3" aria-hidden />
                <span className="max-w-[10rem] truncate">{f}</span>
                <button type="button" aria-label={`Remove ${f}`} onClick={() => setFiles((x) => x.filter((y) => y !== f))} className="rounded-full p-0.5 hover:bg-muted">
                  <X className="h-3 w-3" aria-hidden />
                </button>
              </span>
            ))}
            <input ref={fileRef} type="file" multiple hidden accept="image/*,.pdf" onChange={(e) => setFiles((x) => [...x, ...[...(e.target.files ?? [])].map((f) => f.name)].slice(0, 4))} />
            <Button type="button" size="sm" variant="outline" shape="pill" onClick={() => fileRef.current?.click()} disabled={files.length >= 4}>
              <Paperclip aria-hidden />
              Attach photo or file
            </Button>
          </div>
        </div>
      </div>
    </ActionDialog>
  );
}

/** "Open in school" style link used in a few side cards. */
export function LinkRow({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex items-center gap-1 text-body font-medium text-primary hover:underline">
      {label}
      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
    </button>
  );
}
