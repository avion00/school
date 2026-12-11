/**
 * The Help Center for students, teachers and parents: quick answers, a
 * request to the school in two clicks, and every earlier request with its
 * conversation. Each role gets its own topics and answers.
 */
import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bus,
  CalendarCheck,
  CalendarClock,
  ChevronDown,
  CircleAlert,
  ClipboardList,
  Clock,
  GraduationCap,
  HeartHandshake,
  Inbox,
  KeyRound,
  Mail,
  MapPin,
  MonitorSmartphone,
  Phone,
  Plus,
  ReceiptText,
  RotateCcw,
  Search,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Drawer } from "@/components/ui/drawer";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useMyChildren, useMyRequest, useMyRequests, useSupportActions, useSupportMe } from "@/hooks/support/useSupport";
import { useSchoolDocumentProfile } from "@/hooks/useSchoolDocumentProfile";
import { useUrlState } from "@/hooks/useUrlState";
import { DURATION, EASE_OUT } from "@/lib/motion";
import { CATEGORY, errorText, isOpen, STATUS } from "@/lib/support/meta";
import { cn } from "@/lib/utils";
import type { SupportCategory, SupportTicket } from "@/types/support";

import { Composer, NewRequestDialog, StatusPill, Stars, Thread, TicketRow, type NewRequestPreset } from "./parts";

export type HelpRole = "student" | "teacher" | "parent";

interface Topic {
  label: string;
  hint: string;
  icon: LucideIcon;
  category: SupportCategory;
}

interface Faq {
  q: string;
  a: string;
}

const CONFIG: Record<HelpRole, { description: string; topics: Topic[]; faqs: Faq[] }> = {
  student: {
    description: "Ask your school about marks, attendance, your login or anything else.",
    topics: [
      { label: "Marks & results", hint: "Missing or wrong marks", icon: GraduationCap, category: "exams" },
      { label: "Attendance", hint: "Marked absent by mistake", icon: CalendarCheck, category: "attendance" },
      { label: "Login & app", hint: "Password, can't sign in", icon: KeyRound, category: "account" },
      { label: "Homework & classes", hint: "Assignments, certificates", icon: ClipboardList, category: "academic" },
      { label: "Fees", hint: "Fines and payments", icon: Wallet, category: "fees" },
      { label: "School bus", hint: "Routes and stops", icon: Bus, category: "transport" },
    ],
    faqs: [
      { q: "My marks look wrong. What should I do?", a: "Talk to the subject teacher first. If it still isn't fixed, send a request under Marks & results with the subject and exam name — the exam office checks it within two school days." },
      { q: "I forgot my password.", a: "Tap \"Forgot password\" on the sign-in screen. The code goes to your parent's phone. If you don't get it, send a request under Login & app and the office will reset it." },
      { q: "I was marked absent but I was in class.", a: "Send a request under Attendance with the date and period. Your class teacher confirms and the record is corrected — usually the same day." },
      { q: "How do I get a character or bonafide certificate?", a: "Send a request under Homework & classes saying which certificate and why you need it. You'll be told when to collect it from the front office." },
      { q: "When are results published?", a: "Results open in the app on the date on the exam routine. You'll get a notification as soon as yours are ready." },
      { q: "Who can see my request?", a: "Only the school office and the staff who handle it. Your classmates never see it." },
    ],
  },
  teacher: {
    description: "Get help from the school office — IT, timetable, leave, salary or anything in the app.",
    topics: [
      { label: "Something's broken", hint: "Projector, Wi-Fi, app errors", icon: MonitorSmartphone, category: "technical" },
      { label: "Timetable", hint: "Clashes, rooms, substitutions", icon: CalendarClock, category: "timetable" },
      { label: "Leave & salary", hint: "Slips, leave balance", icon: ReceiptText, category: "leave-payroll" },
      { label: "Marks entry", hint: "Access, deadlines", icon: GraduationCap, category: "exams" },
      { label: "Attendance", hint: "Corrections, late entries", icon: CalendarCheck, category: "attendance" },
      { label: "Login & access", hint: "Passwords, missing classes", icon: KeyRound, category: "account" },
    ],
    faqs: [
      { q: "I can't enter marks for a class I teach.", a: "Check the marks entry deadline first. If it's open and you still can't, send a request under Marks entry with the class and subject — the exam coordinator gives access the same day." },
      { q: "How do I correct attendance I've already submitted?", a: "Open the class register and tap Edit — corrections are allowed for 3 days. After that, send a request under Attendance." },
      { q: "When is the salary slip published?", a: "Salary slips are published on the 15th of each month under My Payroll. Send a request under Leave & salary if yours is missing after that." },
      { q: "My timetable has a clash.", a: "Send a request under Timetable with the day and period. The timetable coordinator moves one lesson and you'll get a notification." },
      { q: "Something in a classroom isn't working.", a: "Send a request under Something's broken with the room number. Add a photo if you can — IT picks it up within a school day." },
    ],
  },
  parent: {
    description: "Ask your child's school about fees, attendance, results, transport or a concern.",
    topics: [
      { label: "Fees & receipts", hint: "Payments, discounts", icon: Wallet, category: "fees" },
      { label: "Leave & attendance", hint: "Apply leave, corrections", icon: CalendarCheck, category: "attendance" },
      { label: "Results", hint: "Report cards, marks", icon: GraduationCap, category: "exams" },
      { label: "Transport", hint: "Bus timing, stops", icon: Bus, category: "transport" },
      { label: "App login", hint: "Can't sign in", icon: KeyRound, category: "account" },
      { label: "A concern", hint: "Wellbeing, behaviour, safety", icon: HeartHandshake, category: "complaint" },
    ],
    faqs: [
      { q: "I paid but don't see a receipt.", a: "Bank and online payments take up to one working day to match. If it's longer, send a request under Fees & receipts with the payment date and amount." },
      { q: "How do I apply leave for my child?", a: "Send a request under Leave & attendance with the dates and reason. The class teacher records it and you'll get a confirmation." },
      { q: "Where is the report card?", a: "Report cards open under Results once the school publishes them. You'll get an SMS on the day." },
      { q: "The bus was late or skipped our stop.", a: "Send a request under Transport with the date and stop. The transport office checks the route log and calls you if needed." },
      { q: "I have a concern about my child's wellbeing.", a: "Choose A concern. These go straight to the principal and counsellor and are treated as high priority and in confidence." },
      { q: "Can I talk to someone directly?", a: "Yes — the school office's phone and hours are on this page. For anything about a class, you can also message the class teacher." },
    ],
  },
};

/* ── One of my requests ───────────────────────────────────────────────── */

function MyRequest({ id, onClose }: { id: string; onClose: () => void }) {
  const query = useMyRequest(id);
  const { reply, rate, reopen } = useSupportActions();
  const [rating, setRating] = useState(0);
  const [feedback, setFeedback] = useState("");
  const [reopening, setReopening] = useState(false);
  const [reason, setReason] = useState("");
  const t = query.data;
  const resolved = t && (t.status === "resolved" || t.status === "closed");

  return (
    <Drawer
      open
      onOpenChange={(o) => !o && onClose()}
      widthClassName="max-w-2xl"
      title={t?.subject ?? "Request"}
      description={t ? <RequestLine t={t} /> : undefined}
      footer={
        t && !resolved ? (
          <div>
            {t.status === "waiting" && (
              <p className="mb-2 flex items-center gap-1.5 text-body font-medium text-warning">
                <CircleAlert className="h-4 w-4" aria-hidden />
                The school is waiting for your reply.
              </p>
            )}
            <Composer
              busy={reply.isPending}
              placeholder="Write a reply to the school…"
              onSend={(body) =>
                reply.mutateAsync({ id: t.id, body }).then(
                  () => toast.success("Reply sent."),
                  (e) => {
                    toast.error(errorText(e));
                    throw e;
                  },
                )
              }
            />
          </div>
        ) : undefined
      }
    >
      {query.isLoading || !t ? (
        <div className="space-y-4 p-5">
          <Skeleton className="h-16 w-3/4 rounded-card" />
          <Skeleton className="ml-auto h-16 w-2/3 rounded-card" />
        </div>
      ) : (
        <div className="flex min-h-full flex-col gap-5 p-5">
          <div className="flex-1">
            <Thread ticket={t} viewer="requester" />
          </div>

          {t.resolution && resolved && (
            <div className="rounded-card bg-success-soft px-4 py-3 text-body">
              <p className="font-semibold text-fg">How it was fixed</p>
              <p className="text-fg-muted">{t.resolution}</p>
            </div>
          )}

          {t.status === "resolved" && t.rating == null && (
            <div className="rounded-card border border-border p-4">
              <p className="text-body font-semibold text-fg">How did the school do?</p>
              <p className="text-body text-fg-muted">Your rating helps the office improve.</p>
              <div className="mt-3">
                <Stars value={rating} onChange={setRating} />
              </div>
              <AnimatePresence initial={false}>
                {rating > 0 && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: DURATION.normal, ease: EASE_OUT }} className="overflow-hidden">
                    <Textarea className="mt-3" rows={2} value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="Anything to add? (optional)" />
                    <div className="mt-3 flex flex-wrap justify-end gap-2">
                      <Button size="sm" variant="ghost" shape="pill" onClick={() => setReopening(true)}>
                        It's not fixed
                      </Button>
                      <Button
                        size="sm"
                        shape="pill"
                        disabled={rate.isPending}
                        onClick={() => rate.mutate({ id: t.id, rating, feedback }, { onSuccess: () => toast.success("Thanks for your feedback."), onError: (e) => toast.error(errorText(e)) })}
                      >
                        Send rating
                      </Button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          {t.rating != null && (
            <div className="flex items-center gap-3 rounded-card border border-border px-4 py-3 text-body text-fg-muted">
              <Stars value={t.rating} size="sm" />
              You rated this {t.rating} out of 5.
            </div>
          )}

          {resolved && (reopening || t.status === "closed") ? (
            reopening ? (
              <div className="rounded-card border border-border p-4">
                <p className="text-body font-semibold text-fg">What's still wrong?</p>
                <Textarea className="mt-2" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Tell the school what still isn't working…" />
                <div className="mt-3 flex justify-end gap-2">
                  <Button size="sm" variant="ghost" shape="pill" onClick={() => setReopening(false)}>
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    shape="pill"
                    disabled={!reason.trim() || reopen.isPending}
                    onClick={() =>
                      reopen.mutate(
                        { id: t.id, reason },
                        {
                          onSuccess: () => {
                            toast.success("Reopened — the school will take another look.");
                            setReopening(false);
                            setReason("");
                          },
                          onError: (e) => toast.error(errorText(e)),
                        },
                      )
                    }
                  >
                    <RotateCcw aria-hidden />
                    Reopen request
                  </Button>
                </div>
              </div>
            ) : (
              <Button variant="outline" shape="pill" className="self-start" onClick={() => setReopening(true)}>
                <RotateCcw aria-hidden />
                Still need help? Reopen
              </Button>
            )
          ) : null}
        </div>
      )}
    </Drawer>
  );
}

function RequestLine({ t }: { t: SupportTicket }) {
  return (
    <span className="flex flex-wrap items-center gap-2">
      <span className="tabular-nums">{t.number}</span>
      <StatusPill status={t.status} requester />
      <span>{CATEGORY[t.category].label}</span>
    </span>
  );
}

/* ── Page ─────────────────────────────────────────────────────────────── */

export function HelpCenter({ role }: { role: HelpRole }) {
  const config = CONFIG[role];
  const [{ show, request, q }, update] = useUrlState({ show: "open", request: "", q: "" });
  const me = useSupportMe();
  const children = useMyChildren();
  const list = useMyRequests();
  const profile = useSchoolDocumentProfile();
  const { create } = useSupportActions();
  const [preset, setPreset] = useState<NewRequestPreset | null | undefined>(undefined);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const rows = useMemo(() => list.data ?? [], [list.data]);
  const openCount = rows.filter((r) => isOpen(r.status)).length;
  const shown = rows.filter((r) => (show === "open" ? isOpen(r.status) : !isOpen(r.status)));
  const needle = q.trim().toLowerCase();
  const faqs = needle ? config.faqs.filter((f) => `${f.q} ${f.a}`.toLowerCase().includes(needle)) : config.faqs;
  const first = me.data?.name.split(" ")[0];
  const waiting = rows.filter((r) => r.status === "waiting").length;
  const school = profile.data;

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        title="Help Center"
        description={config.description}
        actions={
          <Button size="lg" shape="pill" onClick={() => setPreset(null)}>
            <Plus aria-hidden />
            New Request
          </Button>
        }
      />

      {/* Search */}
      <Card variant="highlighted" className="p-6 sm:p-8">
        <div className="relative max-w-2xl">
          <h2 className="text-2xl font-bold text-primary-foreground">{first ? `Hi ${first}, how can we help?` : "How can we help?"}</h2>
          <p className="mt-1 text-body text-primary-foreground/80">Search quick answers, or pick a topic to ask the school.</p>
          <label className="relative mt-5 block">
            <span className="sr-only">Search help</span>
            <Search className="pointer-events-none absolute left-4 top-1/2 h-[1.125rem] w-[1.125rem] -translate-y-1/2 text-fg-muted" aria-hidden />
            <input
              value={q}
              onChange={(e) => update({ q: e.target.value })}
              placeholder="e.g. password, receipt, absent…"
              className="h-12 w-full rounded-pill border-0 bg-surface pl-11 pr-4 text-sm text-fg shadow-card placeholder:text-fg-subtle focus:outline-none focus:ring-2 focus:ring-primary-foreground/60"
            />
          </label>
          {waiting > 0 && (
            <button
              type="button"
              onClick={() => update({ show: "open", request: rows.find((r) => r.status === "waiting")?.id ?? "" })}
              className="mt-4 inline-flex items-center gap-2 rounded-pill bg-primary-foreground/15 px-3.5 py-1.5 text-body font-medium text-primary-foreground transition-colors hover:bg-primary-foreground/25"
            >
              <CircleAlert className="h-4 w-4" aria-hidden />
              The school is waiting for your reply on {waiting === 1 ? "a request" : `${waiting} requests`}
            </button>
          )}
        </div>
      </Card>

      {/* Topics */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {config.topics.map((t, i) => (
          <motion.button
            key={t.label}
            type="button"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: DURATION.normal, ease: EASE_OUT, delay: i * 0.03 }}
            onClick={() => setPreset({ category: t.category })}
            className="group flex flex-col items-start gap-3 rounded-card border border-border/60 bg-card p-4 text-left shadow-card transition-all hover:-translate-y-0.5 hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-soft text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
              <t.icon className="h-5 w-5" aria-hidden />
            </span>
            <span>
              <span className="block text-body font-semibold text-fg">{t.label}</span>
              <span className="block text-2xs text-fg-muted">{t.hint}</span>
            </span>
          </motion.button>
        ))}
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-6">
          {/* Requests */}
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 p-card">
              <div>
                <h2 className="text-lg font-semibold text-fg">My Requests</h2>
                <p className="text-body text-fg-muted">{openCount ? `${openCount} open · replies also come by SMS` : "Everything you've asked the school"}</p>
              </div>
              <SegmentedControl
                size="sm"
                ariaLabel="Show"
                value={show as "open" | "done"}
                onChange={(v) => update({ show: v })}
                options={[
                  { value: "open", label: "Open", count: openCount },
                  { value: "done", label: "Resolved", count: rows.length - openCount },
                ]}
              />
            </div>
            {list.isLoading ? (
              <div className="space-y-3 p-card">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-16 w-full rounded-card" />)}</div>
            ) : list.isError ? (
              <ErrorState title="Couldn't load your requests" description={errorText(list.error)} onRetry={() => void list.refetch()} />
            ) : shown.length === 0 ? (
              <EmptyState
                icon={Inbox}
                title={show === "open" ? "No open requests" : "Nothing resolved yet"}
                description={show === "open" ? "Pick a topic above to ask the school anything." : "Resolved requests stay here so you can look back."}
              />
            ) : (
              <ul className="divide-y divide-border/70">
                {shown.map((r) => (
                  <li key={r.id}>
                    <TicketRow row={r} requester active={request === r.id} onOpen={() => update({ request: r.id }, { push: true })} />
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* Answers */}
          <Card title="Quick Answers" subtitle={needle ? `${faqs.length} matching “${q}”` : "The questions we hear most"}>
            {faqs.length ? (
              <ul className="divide-y divide-border/70">
                {faqs.map((f, i) => {
                  const expanded = needle ? true : openFaq === i;
                  return (
                    <li key={f.q}>
                      <button type="button" aria-expanded={expanded} onClick={() => setOpenFaq(expanded ? null : i)} className="flex w-full items-center justify-between gap-3 py-3.5 text-left">
                        <span className="text-sm font-medium text-fg">{f.q}</span>
                        <ChevronDown className={cn("h-4 w-4 shrink-0 text-fg-muted transition-transform duration-normal", expanded && "rotate-180")} aria-hidden />
                      </button>
                      <AnimatePresence initial={false}>
                        {expanded && (
                          <motion.p
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: "auto" }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: DURATION.normal, ease: EASE_OUT }}
                            className="overflow-hidden pb-4 text-body leading-relaxed text-fg-muted"
                          >
                            {f.a}
                          </motion.p>
                        )}
                      </AnimatePresence>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="flex flex-col items-start gap-3 py-2">
                <p className="text-body text-fg-muted">No quick answer for that yet — the school can help.</p>
                <Button size="sm" shape="pill" onClick={() => setPreset({ subject: q.trim().slice(0, 80) })}>
                  <Plus aria-hidden />
                  Ask the school
                </Button>
              </div>
            )}
          </Card>
        </div>

        {/* Contact */}
        <div className="space-y-6">
          <Card title="Contact the School" subtitle={school?.name}>
            <ul className="space-y-3.5">
              {[
                school?.phone && { icon: Phone, label: school.phone, href: `tel:${school.phone}` },
                school?.email && { icon: Mail, label: school.email, href: `mailto:${school.email}` },
                { icon: Clock, label: "Office: Sun–Fri, 9 AM – 4 PM" },
                school?.address && { icon: MapPin, label: school.address },
              ]
                .filter(Boolean)
                .map((r) => {
                  const row = r as { icon: LucideIcon; label: string; href?: string };
                  return (
                    <li key={row.label} className="flex items-start gap-3 text-body">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-fg-muted">
                        <row.icon className="h-4 w-4" aria-hidden />
                      </span>
                      {row.href ? (
                        <a href={row.href} className="pt-1.5 font-medium text-fg hover:text-primary hover:underline">
                          {row.label}
                        </a>
                      ) : (
                        <span className="pt-1.5 text-fg-muted">{row.label}</span>
                      )}
                    </li>
                  );
                })}
            </ul>
          </Card>
          <Card title="How It Works">
            <ol className="space-y-4">
              {[
                ["Send a request", "Pick a topic and describe what you need."],
                ["The office replies", `Usually within a school day. Urgent ones ${role === "parent" ? "(like a concern about your child) " : ""}first.`],
                ["Rate the help", "Once it's fixed, tell the school how they did."],
              ].map(([title, text], i) => (
                <li key={title} className="flex gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-2xs font-bold text-primary">{i + 1}</span>
                  <span>
                    <span className="block text-body font-semibold text-fg">{title}</span>
                    <span className="block text-body text-fg-muted">{text}</span>
                  </span>
                </li>
              ))}
            </ol>
            <p className="mt-4 rounded-card bg-muted/60 px-3 py-2 text-2xs text-fg-muted">Statuses: {(["open", "in-progress", "waiting", "resolved"] as const).map((s) => STATUS[s].requesterLabel).join(" → ")}</p>
          </Card>
        </div>
      </div>

      {request && <MyRequest id={request} onClose={() => update({ request: "" })} />}

      <NewRequestDialog
        open={preset !== undefined}
        onClose={() => setPreset(undefined)}
        role={role}
        preset={preset}
        children={role === "parent" ? (children.data ?? []) : []}
        busy={create.isPending}
        onSubmit={(input) =>
          create.mutate(input, {
            onSuccess: (row) => {
              toast.success(`Sent to the school · ${row.number}`);
              setPreset(undefined);
              update({ show: "open", request: row.id }, { push: true });
            },
            onError: (e) => toast.error(errorText(e)),
          })
        }
      />
    </div>
  );
}
