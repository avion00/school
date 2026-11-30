import { useMemo, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, BarChart3, CalendarDays, Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Clock, Pencil, Plus, Settings, ShieldCheck, Sparkles, Trophy, UsersRound } from "lucide-react";
import { toast } from "sonner";

import { withTwoStep } from "@/components/access/twoStep";
import { RingChart } from "@/components/charts/RingChart";
import { Sparkline } from "@/components/charts/Sparkline";
import { ExamPage } from "@/components/exams/ExamPage";
import { asColumn, asLesson, formatDay, weekdayName } from "@/components/exams/meta";
import { TimetableGrid } from "@/components/timetable/TimetableGrid";
import { AvatarGroup } from "@/components/ui/avatar-group";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { Card } from "@/components/ui/card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { DateInput } from "@/components/ui/DateInput";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Drawer } from "@/components/ui/drawer";
import { ErrorState } from "@/components/ui/EmptyState";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { KpiCard } from "@/components/ui/KpiCard";
import { NumberStepper } from "@/components/ui/NumberStepper";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { RuleToggleRow } from "@/components/ui/RuleToggleRow";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { Switch } from "@/components/ui/switch";
import { useExamReference } from "@/hooks/exams/useExams";
import { useClassTests, useDecideTest, useEditTest, useRemindTeacher, useSavePolicy, useScheduleTest } from "@/hooks/exams/useExamWorkflows";
import { useUrlState } from "@/hooks/useUrlState";
import { isoDay, parseIsoDay, shift } from "@/lib/dates";
import { collapseOut, DURATION, EASE_OUT } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { examService } from "@/services/examService";
import type { ClassTestInput, ClassTestsView, ClassTestView, TestPolicy } from "@/types/exam";

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Couldn't do that. Please try again.");
const shortName = (name: string) => name.replace(/^(Mr|Ms|Mrs|Dr)\.\s+/, "");
const kindLabel = (k: ClassTestView["kind"]) => (k === "monthly" ? "Monthly" : "Weekly");
/** Rows shown in the queue card; the rest are under "View All". */
const QUEUE_ROWS = 5;
const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "center" });

/** Exams › Class Tests (design image 4). */
export function ClassTestsPage() {
  const [url, setUrl] = useUrlState({ week: "" });
  const q = useClassTests(url.week || undefined);
  if (q.isPending) return <PageSkeleton />;
  if (q.isError || !q.data)
    return (
      <Card className="p-card">
        <ErrorState onRetry={() => void q.refetch()} />
      </Card>
    );
  return <Tests view={q.data} onWeek={(week) => setUrl({ week })} />;
}

function Tests({ view, onWeek }: { view: ClassTestsView; onWeek: (w: string) => void }) {
  const remind = useRemindTeacher();
  const savePolicy = useSavePolicy();
  const [dialog, setDialog] = useState<{ test: ClassTestView | null } | null>(null);
  const [policyOpen, setPolicyOpen] = useState(false);
  const [allOpen, setAllOpen] = useState(false);
  const k = view.kpis;

  const byCell = useMemo(() => {
    const m = new Map<string, ClassTestView[]>();
    for (const t of view.week.tests) m.set(`${t.sectionId}|${t.date}`, [...(m.get(`${t.sectionId}|${t.date}`) ?? []), t]);
    return m;
  }, [view.week.tests]);
  const byId = useMemo(() => new Map(view.week.tests.map((t) => [t.id, t])), [view.week.tests]);
  const overLimit = [...byCell.values()].filter((l) => l.length > view.policy.maxPerClassPerDay).length;
  const weekShift = (n: number) => onWeek(isoDay(shift(parseIsoDay(view.week.start), { days: 7 * n })));
  const toggle = (p: TestPolicy) => savePolicy.mutate(p, { onSuccess: () => toast.success("Test policy saved."), onError: (e) => toast.error(errorText(e)) });
  const chevron = (label: string, onClick: () => void) => ({ label, onClick, icon: ChevronRight });

  const complianceColumns: DataTableColumn<ClassTestsView["compliance"][number]>[] = [
    {
      key: "teacher",
      header: "Teacher",
      render: (c) => (
        <span className="flex items-center gap-2.5">
          <PersonAvatar name={c.teacher.name} src={c.teacher.photoUrl} size="sm" />
          <span className="font-medium text-fg">{shortName(c.teacher.name)}</span>
        </span>
      ),
    },
    { key: "subject", header: "Subject", hideOnMobile: true, render: (c) => <span className="text-fg">{c.subject}</span> },
    {
      key: "planned",
      header: (
        <>
          <span className="hidden sm:inline">Tests Planned vs Done</span>
          <span className="sm:hidden">Done</span>
        </>
      ),
      width: "md:w-56",
      render: (c) => {
        const ratio = c.done / Math.max(1, c.planned);
        return <ProgressBar className="min-w-[6rem]" value={c.done} max={c.planned} size="sm" tone={ratio >= 0.7 ? "brand" : ratio >= 0.35 ? "warning" : "danger"} showValue formatValue={() => `${c.done} / ${c.planned}`} label={`${c.teacher.name}: ${c.done} of ${c.planned} tests done`} />;
      },
    },
    { key: "last", header: "Last Test Date", hideOnMobile: true, render: (c) => <span className="tabular text-fg">{c.lastDate ? formatDay(c.lastDate) : "—"}</span> },
    {
      key: "action",
      header: "Action",
      align: "right",
      render: (c) => (
        <Button permission="exams.create" size="xs" variant="ai-outline" shape="pill" loading={remind.isPending && remind.variables === c.teacher.id} onClick={() => remind.mutate(c.teacher.id, { onSuccess: () => toast.success(`Reminder sent to ${c.teacher.name}.`), onError: (e) => toast.error(errorText(e)) })}>
          Remind
        </Button>
      ),
    },
  ];

  return (
    <ExamPage
      title="Class Tests"
      description="Subject teachers run weekly and monthly tests — you set the rules and approve."
      crumbs={[{ label: "Class Tests" }]}
      actions={
        <>
          <Button variant="outline" size="lg" shape="pill" onClick={() => setPolicyOpen(true)}>
            <ShieldCheck aria-hidden />
            Test Policy
          </Button>
          <Button permission="exams.create" size="lg" shape="pill" onClick={() => setDialog({ test: null })}>
            <Plus aria-hidden />
            Schedule Test
          </Button>
        </>
      }
    >
      <Stagger className="space-y-grid">
        <div className="grid gap-grid sm:grid-cols-2 min-[1360px]:grid-cols-4">
          <StaggerItem>
            <KpiCard
              highlighted
              label="This Month"
              icon={CalendarDays}
              value={k.thisMonth}
              unit="tests"
              headerAside={<CheckCircle2 className="h-7 w-7" aria-hidden />}
              aside={<Sparkline data={k.trend} inverse area className="h-12 w-28" label="Tests per month" />}
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard label="Pending Approval" icon={Clock} tone={k.pending ? "warning" : "default"} value={k.pending} arrow={chevron("Open the approval queue", () => scrollTo("approval-queue"))} />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              iconStyle="tile"
              tone="success"
              label="Avg. Score"
              wrapLabel
              leading={<RingChart value={k.avgScore} showValue size="lg" thickness={7} className="self-center text-lg" label={`Average score ${k.avgScore}%`} />}
              arrow={chevron("Compare teachers", () => scrollTo("compliance"))}
              className="[&_h3]:mt-6"
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              label="Teachers Behind Schedule"
              wrapLabel
              icon={UsersRound}
              tone={k.behind ? "danger" : "default"}
              value={k.behind}
              className="[&_h3]:text-sm"
              arrow={chevron("Open compliance by teacher", () => scrollTo("compliance"))}
              aside={k.behindPeople.length ? <AvatarGroup size="lg" maxVisible={3} items={k.behindPeople.map((p) => ({ id: p.id, name: p.name, imageUrl: p.photoUrl ?? undefined }))} /> : <span className="text-xs text-fg-muted">Everyone on track</span>}
            />
          </StaggerItem>
        </div>

        <div className="grid gap-grid min-[1360px]:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <StaggerItem className="min-w-0">
            <Card
              title="Test Calendar"
              wrapHeader
              icon={CalendarDays}
              className="h-full"
              actions={
                <div className="flex items-center gap-1.5">
                  <StatusChip tone={overLimit ? "danger" : "success"} size="md" className="gap-1">
                    Max {view.policy.maxPerClassPerDay} tests per class per day {overLimit ? `· ${overLimit} over` : <Check className="h-3.5 w-3.5" aria-hidden />}
                  </StatusChip>
                  <IconButton icon={ChevronLeft} size="xs" variant="outline" label="Previous week" onClick={() => weekShift(-1)} />
                  <IconButton icon={ChevronRight} size="xs" variant="outline" label="Next week" onClick={() => weekShift(1)} />
                </div>
              }
            >
              <TimetableGrid
                caption={`Class tests, week of ${formatDay(view.week.start)}: classes by day`}
                columns={view.week.days.map((d, i) => asColumn(d, d, i))}
                rows={view.week.rows.map((r) => ({ id: r.sectionId, label: r.short, ariaLabel: `Class ${r.short}` }))}
                rowHeaderLabel="Class"
                rowHeaderWidth="3.5rem"
                density="compact"
                ruled
                blockLayout="centered"
                emptyText="—"
                columnLabel={(slot) => ({ title: weekdayName(slot.id), sub: formatDay(slot.id), aria: `${weekdayName(slot.id)} ${formatDay(slot.id)}` })}
                lessonAt={(sectionId, date) => {
                  const t = byCell.get(`${sectionId}|${date}`)?.[0];
                  if (!t) return null;
                  const title = `${t.sectionShort} · ${t.subjectName}`;
                  return asLesson({ id: t.id, subject: { id: t.subjectId, name: title, short: title, colorIndex: t.colorIndex }, rowKey: sectionId, colKey: date, label: t.sectionShort });
                }}
                lessonDetail={(l) => {
                  const t = byId.get(l.id);
                  const more = (byCell.get(`${t?.sectionId}|${t?.date}`)?.length ?? 1) - 1;
                  return t ? `${t.approval === "pending" ? "Pending" : `${kindLabel(t.kind)} · ${t.maxMarks} marks`}${more ? ` · +${more}` : ""}` : "";
                }}
                pending={(l) => byId.get(l.id)?.approval === "pending"}
                onLessonClick={(l) => {
                  const t = byId.get(l.id);
                  if (t) setDialog({ test: t });
                }}
              />
            </Card>
          </StaggerItem>

          <StaggerItem className="min-w-0">
            <Card
              id="approval-queue"
              title="Approval Queue"
              icon={CheckCircle2}
              className="h-full"
              actions={
                <Button size="sm" variant="outline" shape="pill" onClick={() => setAllOpen(true)}>
                  View All
                  <ArrowRight aria-hidden />
                </Button>
              }
              bodyClassName="mt-1"
            >
              <Queue tests={view.queue.slice(0, QUEUE_ROWS)} onEdit={(test) => setDialog({ test })} />
              {view.queue.length > QUEUE_ROWS && <p className="pt-2 text-center text-xs text-fg-muted">{view.queue.length - QUEUE_ROWS} more under View All</p>}
            </Card>
          </StaggerItem>
        </div>

        <div className="grid gap-grid min-[1360px]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <StaggerItem>
            <PolicyCard policy={view.policy} onToggle={toggle} onEdit={() => setPolicyOpen(true)} />
          </StaggerItem>
          <StaggerItem className="min-w-0">
            <Card id="compliance" title="Compliance by Teacher" icon={UsersRound} className="h-full">
              <DataTable caption="Class test compliance by teacher this month" columns={complianceColumns} rows={view.compliance} rowKey={(c) => c.teacher.id} density="tight" minWidth="min-w-0 md:min-w-[34rem]" empty={{ title: "No tests were due yet", icon: BarChart3 }} />
            </Card>
          </StaggerItem>
        </div>
      </Stagger>

      <TestDialog key={dialog?.test?.id ?? "new"} open={Boolean(dialog)} test={dialog?.test ?? null} policy={view.policy} onClose={() => setDialog(null)} />
      <PolicyDrawer open={policyOpen} onOpenChange={setPolicyOpen} policy={view.policy} saving={savePolicy.isPending} onSave={(p) => savePolicy.mutate(p, { onSuccess: () => (setPolicyOpen(false), toast.success("Test policy saved.")), onError: (e) => toast.error(errorText(e)) })} />
      <Drawer open={allOpen} onOpenChange={setAllOpen} title="All class tests" description={`${view.month.length} tests this month · ${view.queue.length} waiting for approval`} widthClassName="max-w-lg">
        <div className="space-y-4 p-5">
          {view.queue.length > 0 && (
            <section>
              <h3 className="text-sm font-semibold text-fg">Waiting for approval</h3>
              <Queue tests={view.queue} onEdit={(test) => (setAllOpen(false), setDialog({ test }))} />
            </section>
          )}
          <section>
            <h3 className="text-sm font-semibold text-fg">This month</h3>
            <ul className="divide-y divide-border">
              {view.month.map((t) => (
                <li key={t.id}>
                  <button type="button" onClick={() => (setAllOpen(false), setDialog({ test: t }))} className="flex w-full items-center gap-3 rounded-control py-2 text-left text-sm hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
                    <span className="w-14 shrink-0 text-xs tabular text-fg-muted">{formatDay(t.date)}</span>
                    <span className="min-w-0 flex-1 truncate text-fg">
                      <span className="font-medium">{t.sectionShort}</span> · {t.subjectName} · {kindLabel(t.kind)}
                    </span>
                    <StatusChip tone={t.approval === "pending" ? "warning" : t.avgScore !== null ? "success" : "neutral"}>{t.approval === "pending" ? "Pending" : t.avgScore !== null ? `Avg ${t.avgScore}%` : "Approved"}</StatusChip>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </Drawer>
    </ExamPage>
  );
}

/** Tests waiting for approval; an AI note highlights its row and can be folded. */
function Queue({ tests, onEdit }: { tests: ClassTestView[]; onEdit: (t: ClassTestView) => void }) {
  const decide = useDecideTest();
  const [folded, setFolded] = useState<string[]>([]);
  if (!tests.length) return <p className="py-6 text-center text-sm text-fg-muted">Nothing waiting for approval.</p>;
  return (
    <ul className="divide-y divide-border">
      <AnimatePresence initial={false}>
        {tests.map((t) => {
          const open = Boolean(t.aiNote) && !folded.includes(t.id);
          const who = t.teacher ? shortName(t.teacher.name) : "No teacher";
          return (
            <motion.li key={t.id} layout variants={collapseOut} initial={false} animate="show" exit="exit" className={cn("relative py-2", t.aiNote && "-mx-2 rounded-control bg-ai-light/60 px-2")}>
              {t.aiNote && <span aria-hidden className="absolute inset-y-1 left-0 w-1 rounded-pill bg-ai" />}
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
                <PersonAvatar name={who} src={t.teacher?.photoUrl} size="md" />
                <div className="min-w-[8rem] flex-1">
                  <p className="truncate text-body font-medium text-fg">{who}</p>
                  <p className="truncate text-xs text-fg">
                    {t.sectionShort} · {t.subjectName} · {kindLabel(t.kind)} · {t.maxMarks} marks
                  </p>
                </div>
                <span className="flex items-center gap-1 whitespace-nowrap border-l border-border pl-2.5 text-xs tabular text-fg">
                  <CalendarDays className="h-3.5 w-3.5" aria-hidden />
                  {formatDay(t.date)}
                </span>
                <Button permission="exams.approve" size="xs" shape="pill" loading={decide.isPending && decide.variables?.id === t.id} onClick={() => withTwoStep("exams.approve", () => decide.mutate({ id: t.id, approval: "approved" }, { onSuccess: () => toast.success("Test approved — the teacher was notified."), onError: (e) => toast.error(errorText(e)) }))} aria-label={`Approve ${who}'s ${t.subjectName} test`}>
                  Approve
                </Button>
                <Button permission="exams.edit" size="xs" variant="outline" shape="pill" onClick={() => onEdit(t)} aria-label={`Edit ${who}'s ${t.subjectName} test`}>
                  Edit
                </Button>
              </div>
              {t.aiNote && (
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setFolded((f) => (f.includes(t.id) ? f.filter((x) => x !== t.id) : [...f, t.id]))}
                  className="ml-11 mt-1 flex max-w-full items-center gap-1.5 rounded-sm text-left text-xs font-medium text-ai focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                >
                  <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  <motion.span key={String(open)} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: DURATION.fast, ease: EASE_OUT }} className="truncate">
                    {open ? t.aiNote : "Show AI note"}
                  </motion.span>
                  <ChevronDown className={cn("h-3.5 w-3.5 shrink-0 transition-transform duration-fast", open && "rotate-180")} aria-hidden />
                </button>
              )}
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ul>
  );
}

function PolicyCard({ policy, onToggle, onEdit }: { policy: TestPolicy; onToggle: (p: TestPolicy) => void; onEdit: () => void }) {
  const rows: { icon: typeof CalendarDays; label: string; value?: ReactNode; control?: ReactNode }[] = [
    { icon: CalendarDays, label: "Weekly tests", value: `${policy.weeklyPerSubject} per subject per week` },
    { icon: CalendarDays, label: "Monthly test", value: "last week of the month" },
    { icon: Trophy, label: "Max marks", value: `Weekly ${policy.weeklyMax} · Monthly ${policy.monthlyMax}` },
    { icon: BarChart3, label: "Counts toward final result", value: `${policy.finalPct}%`, control: <Switch checked={policy.countsTowardFinal} onCheckedChange={(countsTowardFinal) => onToggle({ ...policy, countsTowardFinal })} aria-label="Counts toward final result" /> },
    { icon: ShieldCheck, label: "Needs admin approval", control: <Switch checked={policy.needsApproval} onCheckedChange={(needsApproval) => onToggle({ ...policy, needsApproval })} aria-label="Needs admin approval" /> },
  ];
  return (
    <Card title="Test Policy" icon={Settings} className="h-full" actions={<IconButton icon={Pencil} size="xs" variant="ghost" label="Edit the test policy" onClick={onEdit} />}>
      <dl className="divide-y divide-border">
        {rows.map((r) => (
          <div key={r.label} className="grid grid-cols-[1.25rem_minmax(0,1fr)_minmax(0,1.1fr)] items-center gap-3 py-2 text-body">
            <r.icon className="h-4 w-4 text-primary" aria-hidden />
            <dt className="text-fg">{r.label}</dt>
            <dd className="flex min-h-5 items-center justify-between gap-2 border-l border-border pl-3 text-fg">
              <span>{r.value}</span>
              {r.control}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

function PolicyDrawer({ open, onOpenChange, policy, saving, onSave }: { open: boolean; onOpenChange: (o: boolean) => void; policy: TestPolicy; saving: boolean; onSave: (p: TestPolicy) => void }) {
  const [p, setP] = useState(policy);
  // Start from the saved policy every time the drawer opens.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setP(policy);
  }
  return (
    <Drawer open={open} onOpenChange={onOpenChange} title="Test Policy" description="Rules every class test follows" widthClassName="max-w-md" footer={<Button permission="exams.approve" className="w-full" shape="pill" loading={saving} onClick={() => onSave(p)}>Save policy</Button>}>
      <div className="space-y-4 p-5">
        {(
          [
            ["weeklyPerSubject", "Weekly tests per subject per week", 1, 3, ""],
            ["weeklyMax", "Weekly test max marks", 5, 50, "marks"],
            ["monthlyMax", "Monthly test max marks", 10, 100, "marks"],
            ["maxPerClassPerDay", "Max tests per class per day", 1, 4, ""],
            ["finalPct", "Share of the final result", 0, 30, "%"],
          ] as const
        ).map(([key, label, min, max, suffix]) => (
          <div key={key} className="flex items-center justify-between gap-3">
            <span className="text-sm text-fg">{label}</span>
            <NumberStepper value={p[key]} onChange={(v) => setP((x) => ({ ...x, [key]: v }))} min={min} max={max} label={label} suffix={suffix || undefined} />
          </div>
        ))}
        <RuleToggleRow title="Counts toward the final result" checked={p.countsTowardFinal} onCheckedChange={(countsTowardFinal) => setP((x) => ({ ...x, countsTowardFinal }))} />
        <RuleToggleRow title="Needs admin approval" checked={p.needsApproval} onCheckedChange={(needsApproval) => setP((x) => ({ ...x, needsApproval }))} />
      </div>
    </Drawer>
  );
}

function TestDialog({ open, test, policy, onClose }: { open: boolean; test: ClassTestView | null; policy: TestPolicy; onClose: () => void }) {
  const ref = useExamReference();
  const schedule = useScheduleTest();
  const edit = useEditTest();
  const [form, setForm] = useState<ClassTestInput>(() =>
    test ? { sectionId: test.sectionId, subjectId: test.subjectId, date: test.date, kind: test.kind, maxMarks: test.maxMarks, topic: test.topic } : { sectionId: "c9-A", subjectId: "math", date: examService.today(), kind: "weekly", maxMarks: policy.weeklyMax, topic: "" },
  );
  const problem = examService.checkTestPolicy(form, test?.id);
  const sections = (ref.data?.classes ?? []).filter((c) => c.grade >= 4).flatMap((c) => c.sections.map((s) => ({ value: s.id, label: s.short })));
  const submit = () => {
    if (problem) return;
    const done = { onSuccess: () => (onClose(), toast.success(test ? "Test updated." : policy.needsApproval ? "Test scheduled — waiting for approval." : "Test scheduled.")), onError: (e: unknown) => toast.error(errorText(e)) };
    if (test) edit.mutate({ id: test.id, input: form }, done);
    else schedule.mutate(form, done);
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md bg-surface">
        <DialogHeader>
          <DialogTitle>{test ? "Edit class test" : "Schedule a class test"}</DialogTitle>
          <DialogDescription>Checked against the test policy as you go.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid grid-cols-2 gap-3">
            <PremiumSelect aria-label="Class" value={form.sectionId} onChange={(sectionId) => setForm((f) => ({ ...f, sectionId }))} options={sections} />
            <PremiumSelect aria-label="Subject" value={form.subjectId} onChange={(subjectId) => setForm((f) => ({ ...f, subjectId }))} options={(ref.data?.subjects ?? []).map((s) => ({ value: s.id, label: s.name }))} />
          </div>
          <SegmentedControl ariaLabel="Kind" value={form.kind} onChange={(kind) => setForm((f) => ({ ...f, kind, maxMarks: kind === "monthly" ? policy.monthlyMax : policy.weeklyMax }))} options={[{ value: "weekly", label: "Weekly" }, { value: "monthly", label: "Monthly" }]} />
          <div className="grid grid-cols-2 items-end gap-3">
            <div className="space-y-1.5">
              <label htmlFor="test-date" className="text-sm font-medium text-fg">Date</label>
              <DateInput id="test-date" value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} />
            </div>
            <NumberStepper value={form.maxMarks} onChange={(maxMarks) => setForm((f) => ({ ...f, maxMarks }))} min={5} max={100} step={5} label="Max marks" suffix="marks" />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="test-topic" className="text-sm font-medium text-fg">Topic</label>
            <Input id="test-topic" value={form.topic} onChange={(e) => setForm((f) => ({ ...f, topic: e.target.value }))} placeholder="Chapter 6 · Quadratic equations" />
          </div>
          <div aria-live="polite">
            {problem ? (
              <Callout tone="danger" title="Not allowed by the test policy">{problem}</Callout>
            ) : (
              <p className="flex items-center gap-1.5 text-sm text-success">
                <Check className="h-4 w-4" aria-hidden />
                Fits the test policy
              </p>
            )}
          </div>
        </div>
        <DialogFooter className="gap-2">
          {test?.approval === "pending" && <span className="mr-auto text-xs text-fg-muted">Saving keeps it in the approval queue.</span>}
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={Boolean(problem)} loading={schedule.isPending || edit.isPending} onClick={submit}>
            {test ? "Save" : "Schedule"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
