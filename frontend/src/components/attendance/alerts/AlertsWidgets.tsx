import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Bell,
  CalendarX2,
  Check,
  CheckCheck,
  ListChecks,
  Mail,
  MessageSquare,
  MessagesSquare,
  Phone,
  Plus,
  ShieldAlert,
  Smartphone,
  Sparkles,
  UserCog,
  Users,
  UsersRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import { AIInsightCard } from "@/components/ai/AIInsightCard";
import { AI_ICON } from "@/components/ai/aiIcons";
import { AtRiskStudentCard } from "@/components/attendance/AtRiskStudentCard";
import { formatTime } from "@/lib/attendance";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { AvatarGroup } from "@/components/ui/avatar-group";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { DateInput } from "@/components/ui/DateInput";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Drawer } from "@/components/ui/drawer";
import { FormField } from "@/components/ui/form-field";
import { IconTile } from "@/components/ui/IconTile";
import { Input } from "@/components/ui/input";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { ListSkeleton } from "@/components/ui/ListItem";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { RuleToggleRow } from "@/components/ui/RuleToggleRow";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { StaggerItem } from "@/components/ui/Stagger";
import { StatusChip, type ChipTone } from "@/components/ui/StatusChip";
import { Textarea } from "@/components/ui/textarea";
import {
  attendanceToday,
  useAlertsOverview,
  useAtRiskStudents,
  useAttendanceRules,
  useCallParent,
  useCreatePlan,
  useFollowUps,
  useNotifyParents,
  useResolveFollowUp,
  useSaveRules,
  useSaveTemplate,
  useSendMessage,
  useTemplates,
} from "@/hooks/attendance/useAttendance";
import { useFollowUpSuggestions } from "@/hooks/attendance/useAttendanceAi";
import { useBreakpoint } from "@/hooks/useMediaQuery";
import { isoDay, parseIsoDay, shift } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { AIInsight } from "@/types/ai";
import type { AtRiskStudent, AttendanceRules, Channel, CustomRule, DeliveryStatus, FollowUp, FollowUpReason, FollowUpStatus, NotificationTemplate } from "@/types/attendance";
import { formatNumber } from "@/lib/format";

const KPI_GRID = "grid gap-grid sm:grid-cols-2 xl:grid-cols-4";

/* ── KPIs ─────────────────────────────────────────────────────────────── */

export function AlertsKpis() {
  const q = useAlertsOverview();
  return (
    <AsyncContent
      query={q}
      skeleton={<div className={KPI_GRID}>{Array.from({ length: 4 }, (_, i) => <KpiCardSkeleton key={i} />)}</div>}
      isEmpty={(o) => !o}
      frame={(n) => <Card className="p-card">{n}</Card>}
      empty={{ title: "No alerts yet", icon: Bell }}
    >
      {(o) =>
        o && (
          <div className={KPI_GRID}>
            <StaggerItem>
              <KpiCard
                highlighted
                label="Parents Notified Today"
                value={o.parentsNotified.value}
                aside={o.parentsNotified.faces.length ? <AvatarGroup items={o.parentsNotified.faces.map((p) => ({ id: p.id, name: p.name, imageUrl: p.photoUrl ?? undefined }))} size="lg" maxVisible={3} /> : undefined}
                trend={{ value: `${o.parentsNotified.delta}%`, direction: "up", suffix: "vs yesterday" }}
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                label="Replies Received"
                icon={MessagesSquare}
                value={o.replies.value}
                aside={<IconTile icon={MessagesSquare} tone="present" size="lg" />}
                trend={{ value: `${o.replies.delta}%`, direction: "up", suffix: "vs yesterday" }}
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                label="At-risk Students"
                icon={ShieldAlert}
                tone="danger"
                value={o.atRisk.value}
                aside={<IconTile icon={ShieldAlert} tone="absent" size="lg" />}
                trend={{ value: `${Math.abs(o.atRisk.delta)}%`, direction: o.atRisk.delta >= 0 ? "up" : "down", suffix: "vs last week", positive: "down" }}
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                label="Chronic Absentees"
                icon={CalendarX2}
                value={o.chronic.value}
                aside={<IconTile icon={CalendarX2} tone="present" size="lg" />}
                trend={{ value: `${o.chronic.delta}`, direction: "up", suffix: "vs last month", positive: "down" }}
              />
            </StaggerItem>
          </div>
        )
      }
    </AsyncContent>
  );
}

/* ── Follow-up queue ──────────────────────────────────────────────────── */

const REASON_TONE: Record<FollowUpReason, ChipTone> = { "absent-streak": "absent", "absent-today": "absent", "below-threshold": "late", "frequent-late": "excused" };
const STATUS: Record<FollowUpStatus, { label: string; tone: ChipTone }> = {
  waiting: { label: "Waiting", tone: "late" },
  resolved: { label: "Resolved", tone: "present" },
  escalated: { label: "Escalated", tone: "violet" },
};
const CHANNEL: Record<Channel, { label: string; icon: LucideIcon }> = {
  sms: { label: "SMS", icon: MessageSquare },
  call: { label: "Call", icon: Phone },
  app: { label: "Parent app", icon: Smartphone },
  email: { label: "Email", icon: Mail },
};
const DELIVERY: Record<DeliveryStatus, { label: string; icon: LucideIcon; className: string }> = {
  sent: { label: "sent", icon: Check, className: "text-fg-muted" },
  delivered: { label: "delivered", icon: Check, className: "text-attendance-present" },
  read: { label: "read", icon: CheckCheck, className: "text-attendance-present" },
  failed: { label: "failed", icon: X, className: "text-attendance-absent" },
};

export function FollowUpQueueCard() {
  const q = useFollowUps({});
  const resolve = useResolveFollowUp();
  const call = useCallParent();
  const [all, setAll] = useState(false);
  const wide = useBreakpoint("2xl");
  const columns: DataTableColumn<FollowUp>[] = [
    {
      key: "student",
      header: "Student",
      render: (f) => (
        <span className="flex items-center gap-2.5">
          <PersonAvatar name={f.student.name} src={f.student.photoUrl} size="sm" />
          <span className="font-medium text-fg">{f.student.name}</span>
          {f.audience === "teacher" && <StatusChip tone="neutral">Teacher</StatusChip>}
        </span>
      ),
    },
    { key: "class", header: "Class", render: (f) => f.classLabel },
    { key: "reason", header: "Reason", render: (f) => <StatusChip tone={REASON_TONE[f.reason]}>{f.reasonLabel}</StatusChip> },
    { key: "contact", header: "Parent Contact", hideOnMobile: true, render: (f) => <span className="tabular">{f.parentPhone || "—"}</span> },
    {
      key: "channel",
      header: "Channel",
      hideOnMobile: true,
      render: (f) => (
        <span className="flex items-center gap-2">
          {f.channels.map((c) => {
            const ch = CHANNEL[c.channel];
            const d = DELIVERY[c.status];
            return (
              <span key={c.channel} className="inline-flex items-center" title={`${ch.label}: ${d.label}`}>
                <ch.icon className="h-4 w-4 text-fg-muted" aria-hidden />
                <d.icon className={cn("h-3.5 w-3.5", d.className)} aria-hidden />
                <span className="sr-only">
                  {ch.label} {d.label}
                </span>
              </span>
            );
          })}
        </span>
      ),
    },
    { key: "reply", header: "Parent Reply", hideOnMobile: true, render: (f) => <span className={cn("text-body", !f.parentReply && "text-fg-muted")}>{f.parentReply ?? "No reply yet"}</span> },
    {
      key: "status",
      header: "Status",
      render: (f) => (
        <AnimatePresence mode="wait" initial={false}>
          <motion.span key={f.status} initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.85 }} className="inline-flex">
            <StatusChip tone={STATUS[f.status].tone}>{STATUS[f.status].label}</StatusChip>
          </motion.span>
        </AnimatePresence>
      ),
    },
  ];
  const rows = q.data ?? [];
  return (
    <Card
      title="Follow-up Queue"
      icon={ListChecks}
      className="h-full"
      actions={
        <Button variant="link" size="sm" className="px-0" onClick={() => setAll((v) => !v)}>
          {all ? "Show open only" : "View All"}
        </Button>
      }
    >
      <DataTable
        columns={columns}
        rows={all ? rows : rows.filter((f) => f.status !== "resolved").slice(0, 8)}
        rowKey={(f) => f.id}
        loading={q.isPending}
        error={q.isError ? { onRetry: () => void q.refetch() } : undefined}
        pageSize={all ? 8 : undefined}
        density="compact"
        hiddenColumns={wide ? [] : ["contact"]}
        minWidth="min-w-[44rem]"
        empty={{ title: "No follow-ups waiting" }}
        caption="Follow-up queue"
        rowActions={(f) => (
          <span className="flex gap-1.5">
            <Button permission="attendance.create"
              variant="outline"
              size="xs"
              shape="pill"
              disabled={!f.parentPhone}
              loading={call.isPending && call.variables === f.id}
              onClick={() =>
                call.mutate(f.id, {
                  onSuccess: (r) => toast.info(`Calling ${f.audience === "teacher" ? f.student.name : `${r?.name ?? f.student.name}'s parent`}…`, { description: `${r?.phone ?? f.parentPhone} · calls open in your phone app once telephony is connected.` }),
                  onError: () => toast.error("Couldn't start the call."),
                })
              }
              aria-label={`Call ${f.student.name}'s parent`}
            >
              <Phone aria-hidden />
              Call
            </Button>
            <Button permission="attendance.create"
              variant="soft"
              size="xs"
              shape="pill"
              disabled={f.status === "resolved"}
              onClick={() =>
                resolve.mutate(f.id, {
                  onSuccess: () => toast.success(`Follow-up for ${f.student.name} resolved.`),
                  onError: () => toast.error("Couldn't update the follow-up."),
                })
              }
              aria-label={`Mark the follow-up for ${f.student.name} resolved`}
            >
              <Check aria-hidden />
              {f.status === "resolved" ? "Resolved" : "Mark Resolved"}
            </Button>
          </span>
        )}
      />
    </Card>
  );
}

/* ── Automation rules ─────────────────────────────────────────────────── */

type ActionKey = keyof AttendanceRules["actions"];
const RULE_ROWS: { key: ActionKey; icon: LucideIcon; tone: ChipTone; title: (r: AttendanceRules) => string }[] = [
  { key: "notifyParents", icon: Bell, tone: "present", title: (r) => `Notify parent when absent (${formatTime(r.hours.absentAfter)})` },
  { key: "alertClassTeacher", icon: Users, tone: "excused", title: (r) => `Alert class teacher after ${r.teacherAlertAfter} absences` },
  { key: "weeklySummary", icon: CalendarX2, tone: "excused", title: () => "Weekly summary to parents (Fri 4 PM)" },
  { key: "escalateToPrincipal", icon: AlertTriangle, tone: "late", title: (r) => `Escalate to principal below ${r.escalateBelow}%` },
];

export function AutomationRulesCard() {
  const rules = useAttendanceRules();
  const save = useSaveRules();
  const [adding, setAdding] = useState(false);
  const set = (next: AttendanceRules, label: string, on: boolean) =>
    save.mutate(next, {
      onSuccess: () => toast.success(`${label} ${on ? "on" : "off"}.`),
      onError: () => toast.error("Couldn't change the rule."),
    });
  return (
    <Card
      title="Automation Rules"
      icon={Sparkles}
      className="h-full"
      actions={
        <Button permission="attendance.edit" variant="link" size="sm" className="gap-1 px-0" onClick={() => setAdding(true)} disabled={!rules.data}>
          <Plus className="h-4 w-4" aria-hidden />
          New Rule
        </Button>
      }
    >
      <p className="-mt-1 mb-2 text-xs text-fg-muted">
        Same rules as{" "}
        <Link to="/communication/automations" className="font-medium text-primary hover:underline">
          Communication › Automations
        </Link>
        : a change here shows there too.
      </p>
      <AsyncContent query={rules} skeleton={<ListSkeleton rows={4} />}>
        {(r) =>
          r && (
            <div>
              {RULE_ROWS.map((row) => (
                <RuleToggleRow
                  key={row.key}
                  icon={row.icon}
                  iconTone={row.tone}
                  title={row.title(r)}
                  checked={r.actions[row.key]}
                  onCheckedChange={(on) => set({ ...r, actions: { ...r.actions, [row.key]: on } }, row.title(r), on)}
                />
              ))}
              {r.custom.map((c) => (
                <RuleToggleRow
                  key={c.id}
                  icon={UserCog}
                  iconTone="ai"
                  title={c.name}
                  description={customRuleText(c)}
                  checked={c.enabled}
                  onCheckedChange={(on) => set({ ...r, custom: r.custom.map((x) => (x.id === c.id ? { ...x, enabled: on } : x)) }, c.name, on)}
                />
              ))}
            </div>
          )
        }
      </AsyncContent>
      {rules.data && <NewRuleDialog open={adding} onOpenChange={setAdding} rules={rules.data} />}
    </Card>
  );
}

const TRIGGER_TEXT: Record<CustomRule["trigger"], (n: number) => string> = {
  "absent-days": (n) => `Absent ${n} days in a row`,
  "below-pct": (n) => `Attendance below ${n}%`,
  "late-count": (n) => `Late ${n} times in a week`,
};
const ACTION_TEXT: Record<CustomRule["action"], string> = { "notify-parent": "notify the parent", "notify-teacher": "alert the class teacher", "notify-principal": "escalate to the principal" };
const customRuleText = (c: CustomRule) => `${TRIGGER_TEXT[c.trigger](c.threshold)} → ${ACTION_TEXT[c.action]}`;

function NewRuleDialog({ open, onOpenChange, rules }: { open: boolean; onOpenChange: (open: boolean) => void; rules: AttendanceRules }) {
  const save = useSaveRules();
  const [name, setName] = useState("");
  const [trigger, setTrigger] = useState<CustomRule["trigger"]>("absent-days");
  const [threshold, setThreshold] = useState("3");
  const [action, setAction] = useState<CustomRule["action"]>("notify-teacher");
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (!open) return;
    setName("");
    setTrigger("absent-days");
    setThreshold("3");
    setAction("notify-teacher");
    setTouched(false);
  }, [open]);
  const n = Number(threshold);
  const valid = name.trim() && Number.isFinite(n) && n > 0 && n <= 100;
  const submit = () => {
    setTouched(true);
    if (!valid) return;
    const rule: CustomRule = { id: `cr-${Date.now().toString(36)}`, name: name.trim(), trigger, threshold: n, action, enabled: true };
    save.mutate(
      { ...rules, custom: [...rules.custom, rule] },
      {
        onSuccess: () => {
          toast.success(`Rule “${rule.name}” added.`, { description: customRuleText(rule) });
          onOpenChange(false);
        },
        onError: () => toast.error("Couldn't add the rule."),
      },
    );
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-card border-border bg-surface">
        <DialogHeader>
          <DialogTitle>New automation rule</DialogTitle>
          <DialogDescription>When something happens, the system follows up for you.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <FormField label="Name" required error={touched && !name.trim() ? "Give the rule a name" : undefined}>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Long absence alert" />
          </FormField>
          <FormField label="When">
            <PremiumSelect
              value={trigger}
              onChange={(v) => setTrigger(v as CustomRule["trigger"])}
              options={[
                { value: "absent-days", label: "A student is absent N days in a row" },
                { value: "below-pct", label: "Attendance drops below N%" },
                { value: "late-count", label: "A student is late N times in a week" },
              ]}
              aria-label="Trigger"
            />
          </FormField>
          <FormField label="N" required error={touched && !(n > 0 && n <= 100) ? "Enter a number from 1 to 100" : undefined}>
            <Input type="number" min={1} max={100} value={threshold} onChange={(e) => setThreshold(e.target.value)} className="w-32" />
          </FormField>
          <FormField label="Then">
            <SegmentedControl
              options={[
                { value: "notify-parent", label: "Parent" },
                { value: "notify-teacher", label: "Class teacher" },
                { value: "notify-principal", label: "Principal" },
              ]}
              value={action}
              onChange={(v) => setAction(v as CustomRule["action"])}
              semantics="radio"
              ariaLabel="Who is notified"
              size="sm"
              stretch
            />
          </FormField>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" shape="pill" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button permission="attendance.edit" shape="pill" onClick={submit} loading={save.isPending}>
            Add Rule
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ── At-risk students ─────────────────────────────────────────────────── */

export function AtRiskCard({ id, highlighted }: { id?: string; highlighted?: boolean }) {
  const q = useAtRiskStudents();
  const rules = useAttendanceRules();
  const [all, setAll] = useState(false);
  const [planFor, setPlanFor] = useState<AtRiskStudent | null>(null);
  const threshold = rules.data?.atRiskThreshold ?? 75;
  return (
    <Card
      id={id}
      title="At-risk Students"
      icon={UsersRound}
      className={cn("h-full scroll-mt-6 transition-shadow", highlighted && "ring-2 ring-primary/50")}
      actions={
        <Button variant="link" size="sm" className="px-0" onClick={() => setAll((v) => !v)}>
          {all ? "Show fewer" : `View All${q.data ? ` (${q.data.length})` : ""}`}
        </Button>
      }
    >
      <AsyncContent
        query={q}
        skeleton={<div className="grid gap-3 sm:grid-cols-3">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-48 rounded-card" />)}</div>}
        empty={{ title: `Nobody is below ${threshold}%`, icon: UsersRound }}
      >
        {(rows) => (
          <ul className="grid gap-3 sm:grid-cols-3">
            {(all ? rows : rows.slice(0, 3)).map((r) => (
              <li key={r.student.id}>
                <AtRiskStudentCard
                  name={r.student.name}
                  photoUrl={r.student.photoUrl}
                  classLabel={r.classLabel}
                  pct={r.pct}
                  trend={r.trend}
                  threshold={threshold}
                  hasPlan={r.hasPlan}
                  onCreatePlan={() => setPlanFor(r)}
                />
              </li>
            ))}
          </ul>
        )}
      </AsyncContent>
      <PlanDialog student={planFor} threshold={threshold} onOpenChange={(o) => !o && setPlanFor(null)} />
    </Card>
  );
}

const PLAN_STEPS = ["Weekly call with the parents", "Daily check-in with the class teacher", "Meeting with the school counsellor", "Morning reminder by SMS"];

function PlanDialog({ student, threshold, onOpenChange }: { student: AtRiskStudent | null; threshold: number; onOpenChange: (open: boolean) => void }) {
  const create = useCreatePlan();
  const [goal, setGoal] = useState(String(threshold + 10));
  const [steps, setSteps] = useState<string[]>(PLAN_STEPS.slice(0, 2));
  const [review, setReview] = useState("");
  useEffect(() => {
    if (!student) return;
    setGoal(String(Math.min(100, threshold + 10)));
    setSteps(PLAN_STEPS.slice(0, 2));
    setReview(isoDay(shift(parseIsoDay(attendanceToday()), { days: 14 })));
  }, [student, threshold]);
  const submit = () => {
    if (!student) return;
    create.mutate(student.student.id, {
      onSuccess: () => {
        toast.success(`Attendance plan created for ${student.student.name}.`, { description: `Goal ${goal}% · review on ${review}` });
        onOpenChange(false);
      },
      onError: () => toast.error("Couldn't create the plan."),
    });
  };
  return (
    <Dialog open={Boolean(student)} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-card border-border bg-surface">
        <DialogHeader>
          <DialogTitle>Attendance plan{student ? ` — ${student.student.name}` : ""}</DialogTitle>
          <DialogDescription>{student ? `Class ${student.classLabel} · ${student.pct}% over the last 30 school days` : ""}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <FormField label="Goal (%)">
            <Input type="number" min={1} max={100} value={goal} onChange={(e) => setGoal(e.target.value)} className="w-32" />
          </FormField>
          <fieldset className="space-y-2">
            <legend className="mb-1 text-sm font-medium text-fg">Steps</legend>
            {PLAN_STEPS.map((s) => (
              <label key={s} className="flex items-center gap-2 text-sm text-fg">
                <Checkbox checked={steps.includes(s)} onCheckedChange={(v) => setSteps((cur) => (v === true ? [...cur, s] : cur.filter((x) => x !== s)))} />
                {s}
              </label>
            ))}
          </fieldset>
          <FormField label="Review on">
            <DateInput value={review} onChange={(e) => setReview(e.target.value)} />
          </FormField>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" shape="pill" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button permission="attendance.create" shape="pill" onClick={submit} loading={create.isPending} disabled={!steps.length}>
            Create plan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ── AI follow-up suggestions ─────────────────────────────────────────── */

const HEALTH_NOTICE = "Dear parents, many absences this month are due to fever. Please keep sick children at home, send a note through the app, and contact the school nurse if symptoms last more than two days.";

export function FollowUpSuggestionsCard() {
  const q = useFollowUpSuggestions();
  const notify = useNotifyParents();
  const send = useSendMessage();
  const run = async (i: AIInsight) => {
    const a = i.action;
    if (!a) return;
    if (a.kind === "notify-parents") {
      const ids = (a.payload?.studentIds ?? "").split(",").filter(Boolean);
      const r = await notify.mutateAsync({ studentIds: ids, reason: a.payload?.reason });
      toast.success(`${r.sent} ${r.sent === 1 ? "family" : "families"} added to the call list.`, { description: "They're in the Follow-up Queue." });
    } else if (a.kind === "schedule-meeting") {
      await notify.mutateAsync({ studentIds: [a.payload?.studentId ?? ""], reason: "Meeting requested" });
      toast.success(`Meeting request sent to ${a.payload?.studentName ?? "the student"}'s guardian.`);
    } else if (a.kind === "send-notice") {
      const r = await send.mutateAsync({ audience: "parents", sectionIds: [], body: HEALTH_NOTICE });
      toast.success(`Health notice sent to ${formatNumber(r.recipients)} parents.`);
    }
  };
  return (
    <AIInsightCard
      title="AI Follow-up Suggestions"
      className="h-full"
      loading={q.isPending}
      error={q.isError ? { onRetry: () => void q.refetch() } : undefined}
      generatedAt={q.dataUpdatedAt ? new Date(q.dataUpdatedAt).toISOString() : null}
      items={(q.data ?? []).map((i) => ({
        id: i.id,
        icon: AI_ICON[i.icon],
        text: i.text,
        actionLabel: i.action?.label,
        doneLabel: "Done",
        onAction: i.action
          ? () =>
              run(i).catch((e: unknown) => {
                toast.error(e instanceof Error ? e.message : "Couldn't do that.");
                throw e;
              })
          : undefined,
      }))}
    />
  );
}

/* ── Templates drawer ─────────────────────────────────────────────────── */

const CHANNEL_OPTIONS = (Object.keys(CHANNEL) as Channel[]).map((c) => ({ value: c, label: CHANNEL[c].label }));

export function TemplatesDrawer({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const templates = useTemplates();
  const save = useSaveTemplate();
  const [selected, setSelected] = useState<string | null>(null);
  const [draft, setDraft] = useState<NotificationTemplate | null>(null);
  const list = useMemo(() => templates.data ?? [], [templates.data]);
  useEffect(() => {
    if (!open || draft) return;
    const first = list[0];
    if (first) {
      setSelected(first.id);
      setDraft({ ...first });
    }
  }, [open, list, draft]);
  useEffect(() => {
    if (!open) {
      setDraft(null);
      setSelected(null);
    }
  }, [open]);
  const pick = (t: NotificationTemplate) => {
    setSelected(t.id);
    setDraft({ ...t });
  };
  const create = () => {
    setSelected("new");
    setDraft({ id: "new", name: "New template", channel: "sms", body: "Dear Parent, {student_name} ({class}) …" });
  };
  const submit = () => {
    if (!draft || !draft.name.trim() || !draft.body.trim()) {
      toast.error("A template needs a name and a message.");
      return;
    }
    save.mutate(draft, { onSuccess: () => toast.success(`Template “${draft.name}” saved.`), onError: () => toast.error("Couldn't save the template.") });
  };
  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title="Notification templates"
      description="Shared with Communication › Templates. {student_name}, {class}, {date}, {time} and {teacher_name} are filled in."
      widthClassName="max-w-2xl"
      footer={
        <div className="flex justify-between gap-2">
          <Button permission="attendance.edit" variant="outline" shape="pill" onClick={create}>
            <Plus aria-hidden />
            New template
          </Button>
          <Button permission="attendance.edit" shape="pill" onClick={submit} loading={save.isPending} disabled={!draft}>
            Save template
          </Button>
        </div>
      }
    >
      {templates.isPending ? (
        <ListSkeleton rows={4} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)]">
          <ul className="space-y-1" aria-label="Templates">
            {list.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => pick(t)}
                  aria-current={selected === t.id}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-tile px-3 py-2 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                    selected === t.id ? "bg-primary-soft font-medium text-primary" : "text-fg hover:bg-surface-muted",
                  )}
                >
                  {(() => {
                    const Icon = CHANNEL[t.channel].icon;
                    return <Icon className="h-4 w-4 shrink-0" aria-hidden />;
                  })()}
                  <span className="truncate">{t.name}</span>
                </button>
              </li>
            ))}
          </ul>
          {draft && (
            <div className="space-y-4">
              <FormField label="Name" required>
                <Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
              </FormField>
              <FormField label="Channel">
                <SegmentedControl options={CHANNEL_OPTIONS} value={draft.channel} onChange={(channel) => setDraft({ ...draft, channel })} semantics="radio" ariaLabel="Channel" size="sm" />
              </FormField>
              <FormField label="Message" required hint={`${draft.body.length} characters`}>
                <Textarea rows={6} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
              </FormField>
            </div>
          )}
        </div>
      )}
    </Drawer>
  );
}

/* ── Send message ─────────────────────────────────────────────────────── */

const CLASS_OPTIONS = [{ value: "all", label: "Whole school" }, ...Array.from({ length: 10 }, (_, i) => ({ value: `c${i + 1}`, label: `Class ${i + 1}` }))];

export function SendMessageDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const templates = useTemplates();
  const send = useSendMessage();
  const [audience, setAudience] = useState<"parents" | "teachers">("parents");
  const [scope, setScope] = useState("all");
  const [body, setBody] = useState("");
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (!open) return;
    setAudience("parents");
    setScope("all");
    setBody("");
    setTouched(false);
  }, [open]);
  const submit = () => {
    setTouched(true);
    if (!body.trim()) return;
    const sectionIds = scope === "all" ? [] : ["A", "B", "C"].map((s) => `${scope}-${s}`);
    send.mutate(
      { audience, sectionIds, body },
      {
        onSuccess: (r) => {
          toast.success(`Message sent to ${formatNumber(r.recipients)} ${audience}.`);
          onOpenChange(false);
        },
        onError: () => toast.error("Couldn't send the message."),
      },
    );
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg rounded-card border-border bg-surface">
        <DialogHeader>
          <DialogTitle>Send message</DialogTitle>
          <DialogDescription>Goes out by SMS and the parent app.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <FormField label="To">
            <SegmentedControl
              options={[
                { value: "parents", label: "Parents" },
                { value: "teachers", label: "Class teachers" },
              ]}
              value={audience}
              onChange={setAudience}
              semantics="radio"
              ariaLabel="Recipients"
              size="sm"
            />
          </FormField>
          <FormField label="Classes">
            <PremiumSelect value={scope} onChange={setScope} options={CLASS_OPTIONS} aria-label="Classes" />
          </FormField>
          <FormField label="Start from a template">
            <PremiumSelect
              value=""
              onChange={(id) => setBody(templates.data?.find((t) => t.id === id)?.body ?? body)}
              options={(templates.data ?? []).map((t) => ({ value: t.id, label: t.name }))}
              placeholder="Choose a template (optional)"
              aria-label="Template"
            />
          </FormField>
          <FormField label="Message" required error={touched && !body.trim() ? "Write a message" : undefined}>
            <Textarea rows={5} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write your message…" />
          </FormField>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" shape="pill" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button permission="attendance.create" shape="pill" onClick={submit} loading={send.isPending}>
            Send
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
