import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { CalendarOff, Check, CheckCircle2, ChevronLeft, ChevronRight, CircleAlert, Clock, Printer, RotateCcw, Save, Sparkles, UsersRound } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";

import { formatDayLong, MARK_ORDER, METHOD_LABEL, STATUS_META } from "@/components/attendance/meta";
import { PeriodCard, RegisterSuggestionCard, SpotlightCard } from "@/components/attendance/register/RegisterWidgets";
import { StudentAttendanceCard, StudentAttendanceCardSkeleton, type StudentCardVariant } from "@/components/attendance/StudentAttendanceCard";
import { RingChart } from "@/components/charts/RingChart";
import { PageHeader } from "@/components/layout/PageHeader";
import { PrintTable } from "@/components/print/PrintTable";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { IconButton } from "@/components/ui/icon-button";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { StatGroup } from "@/components/ui/StatGroup";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { UnsavedChangesBar } from "@/components/ui/UnsavedChangesBar";
import { attendanceToday, useClassRegister, useUpdateAttendance } from "@/hooks/attendance/useAttendance";
import { usePrint } from "@/hooks/usePrint";
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard";
import { useUrlState } from "@/hooks/useUrlState";
import { formatTime, ratePct } from "@/lib/attendance";
import { isoDay, parseIsoDay, shift } from "@/lib/dates";
import { STAGGER } from "@/lib/motion";
import type { MarkStatus, RegisterEntry } from "@/types/attendance";
import { useDraftSnapshot } from "@/hooks/useDraftSnapshot";

type Tab = "all" | "review" | MarkStatus;
interface Mark {
  status: MarkStatus | null;
  review: boolean;
}
/** Unsaved edits, by student id (only students someone changed). */
type Overrides = Record<string, Mark>;

const TABS: Tab[] = ["all", "review", ...MARK_ORDER];
const STAGGER_MS = STAGGER * 1000 * 2;

const variantOf = (m: Mark): StudentCardVariant => (m.review ? "review" : m.status === "absent" ? "absent" : "normal");

/** Attendance › Students › Class 8A (design image 3): the register for one class and day. */
export function ClassRegisterPage() {
  const { classId = "", sectionId = "" } = useParams();
  const today = attendanceToday();
  const [state, update] = useUrlState({ date: "", tab: "all" });
  const date = /^\d{4}-\d{2}-\d{2}$/.test(state.date) && state.date <= today ? state.date : today;
  const tab = (TABS.includes(state.tab as Tab) ? state.tab : "all") as Tab;
  const reg = useClassRegister(classId, sectionId, date);
  const save = useUpdateAttendance();
  const { printing, print } = usePrint();

  const [overrides, setOverrides] = useState<Overrides>({});
  const [history, setHistory] = useState<Overrides[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [pendingDate, setPendingDate] = useState<string | null>(null);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  const r = reg.data;
  const entries = useMemo(() => r?.entries ?? [], [r]);
  const base = useMemo(() => Object.fromEntries(entries.map((e) => [e.student.id, { status: e.record.status, review: e.record.needsReview }])) as Overrides, [entries]);
  const markOf = (id: string): Mark => overrides[id] ?? base[id] ?? { status: null, review: false };
  const changed = entries.filter((e) => {
    const o = overrides[e.student.id];
    return o && (o.status !== e.record.status || o.review !== e.record.needsReview);
  });
  const dirty = changed.length > 0;
  useDraftSnapshot(`register:${classId}:${sectionId}:${date}`, dirty ? overrides : null, setOverrides, !!r);
  const { blocker } = useUnsavedChangesGuard(dirty);

  // A new class or day starts clean.
  useEffect(() => {
    setOverrides({});
    setHistory([]);
    setSelected(null);
  }, [classId, sectionId, date]);

  // Spotlight: the first student who needs review, else the first student.
  useEffect(() => {
    if (selected || !entries.length) return;
    setSelected((entries.find((e) => e.record.needsReview) ?? entries[0]).student.id);
  }, [entries, selected]);

  const marks = entries.map((e) => markOf(e.student.id));
  const count = (s: MarkStatus) => marks.filter((m) => m.status === s).length;
  const counts = { present: count("present"), late: count("late"), absent: count("absent"), excused: count("excused") };
  const review = marks.filter((m) => m.review).length;
  const unmarked = marks.filter((m) => m.status === null).length;
  const pct = ratePct({ enrolled: entries.length, present: counts.present, late: counts.late });

  const remember = () => setHistory((h) => [...h.slice(-19), overrides]);
  const setStatus = (id: string, status: MarkStatus) => {
    remember();
    setOverrides((o) => ({ ...o, [id]: { status, review: false } }));
    setSelected(id);
  };

  const markAllPresent = () => {
    const targets = entries.filter((e) => {
      const m = markOf(e.student.id);
      return m.status === null || m.review;
    });
    if (!targets.length) {
      toast.info("Everyone is already marked.");
      return;
    }
    const snapshot = overrides;
    remember();
    timers.current.forEach((t) => window.clearTimeout(t));
    // Staggered: the cards change one after another.
    timers.current = targets.map((e, i) =>
      window.setTimeout(() => setOverrides((o) => ({ ...o, [e.student.id]: { status: "present", review: false } })), i * STAGGER_MS),
    );
    toast.success(`${targets.length} ${targets.length === 1 ? "student" : "students"} marked present`, {
      description: "Only unmarked and review students were changed.",
      action: {
        label: "Undo",
        onClick: () => {
          timers.current.forEach((t) => window.clearTimeout(t));
          setOverrides(snapshot);
          // This step is undone: drop it from the toolbar's undo history too.
          setHistory((h) => h.slice(0, -1));
        },
      },
    });
  };

  const undo = () => {
    const prev = history.at(-1);
    if (prev === undefined) return;
    timers.current.forEach((t) => window.clearTimeout(t));
    setOverrides(prev);
    setHistory((h) => h.slice(0, -1));
  };

  const saveAll = () => {
    if (!r || !dirty) return;
    save.mutate(
      changed.map((e) => ({ studentId: e.student.id, sectionId: r.section.sectionId, date, status: markOf(e.student.id).status })),
      {
        onSuccess: (result) => {
          setOverrides({});
          setHistory([]);
          if (result.queued) return void toast.info(`Kept on this device: ${changed.length} ${changed.length === 1 ? "change" : "changes"} will sync.`);
          toast.success(`Register saved for ${r.section.className} · ${r.section.section}.`, { description: `${changed.length} ${changed.length === 1 ? "change" : "changes"} · class card, heatmap and overview updated.` });
        },
        onError: () => toast.error("Couldn't save the register. Please try again."),
      },
    );
  };

  const goToDate = (next: string) => {
    if (next > today) return;
    if (dirty) setPendingDate(next);
    else update({ date: next === today ? "" : next });
  };
  const day = (n: number) => isoDay(shift(parseIsoDay(date), { days: n }));

  const visible = entries.filter((e) => {
    const m = markOf(e.student.id);
    return tab === "all" || (tab === "review" ? m.review : m.status === tab);
  });
  const tabCount = (t: Tab) => (t === "all" ? entries.length : t === "review" ? review : counts[t]);

  const title = r ? `${r.section.className} · Section ${r.section.section}` : "Class register";
  const notFound = reg.isSuccess && !r;

  return (
    <div className="space-y-6 pb-20">
      <PageHeader
        size="display"
        breadcrumbs={[{ label: "Attendance", to: "/attendance" }, { label: "Students", to: "/attendance/students" }, { label: r ? `Class ${r.section.label}` : "Register" }]}
        title={title}
        description={
          r
            ? `Class teacher: ${r.teacher?.name ?? "—"} · ${entries.length} students${r.autoMarkedAt ? ` · Auto-marked at ${formatTime(r.autoMarkedAt)}` : ""}`
            : undefined
        }
        actions={
          <>
            <div className="flex h-11 items-center gap-1 rounded-pill border border-primary/70 bg-surface px-1.5" role="group" aria-label="Register date">
              <IconButton icon={ChevronLeft} size="sm" label="Previous day" onClick={() => goToDate(day(-1))} />
              <span className="min-w-[7.5rem] text-center text-sm font-medium text-fg" aria-live="polite">
                {formatDayLong(date)}
              </span>
              <IconButton icon={ChevronRight} size="sm" label="Next day" onClick={() => goToDate(day(1))} disabled={date >= today} />
            </div>
            <Button permission="attendance.export" variant="outline-primary" size="lg" shape="pill" onClick={print} disabled={!entries.length}>
              <Printer aria-hidden />
              Print
            </Button>
            <Button permission="attendance.edit" size="lg" shape="pill" onClick={saveAll} disabled={!dirty} loading={save.isPending}>
              <Save aria-hidden />
              Save Changes
            </Button>
          </>
        }
      />

      {reg.isError ? (
        <Card className="p-card">
          <ErrorState onRetry={() => void reg.refetch()} />
        </Card>
      ) : notFound ? (
        <Card className="p-card">
          <EmptyState
            icon={UsersRound}
            title="Class not found"
            action={
              <Button asChild shape="pill" variant="outline-primary">
                <Link to="/attendance/students">Back to classes</Link>
              </Button>
            }
          />
        </Card>
      ) : r?.holiday ? (
        <Card className="p-card">
          <EmptyState
            icon={CalendarOff}
            title={`${formatDayLong(date)} is a holiday`}
            description={`${r.holiday.name} — there is no register for this day.`}
            action={
              <Button shape="pill" variant="outline-primary" onClick={() => goToDate(today)}>
                Go to today
              </Button>
            }
          />
        </Card>
      ) : (
        <Stagger className="space-y-grid">
          <StaggerItem>
            <Card className="p-card">
              {reg.isPending ? (
                <Skeleton className="h-14 w-full" />
              ) : (
                <StatGroup
                  layout="strip"
                  items={[
                    { label: "Present", value: counts.present, icon: UsersRound, iconTone: "present" },
                    { label: "Late", value: counts.late, icon: Clock, iconTone: "late" },
                    { label: "Absent", value: counts.absent, icon: CircleAlert, iconTone: "absent" },
                    { label: "Excused", value: counts.excused, icon: CheckCircle2, iconTone: "excused" },
                  ]}
                  aside={
                    <>
                      <span className="flex items-center gap-3">
                        <RingChart value={pct} tone="present" thickness={9} className="h-12 w-12" label={`${pct}% present`} />
                        <span className="text-2xl font-semibold tabular text-fg">{pct}%</span>
                      </span>
                      {review > 0 ? (
                        <button
                          type="button"
                          onClick={() => update({ tab: "review" })}
                          className="flex items-center gap-2 rounded-tile border border-ai/20 bg-ai-gradient px-3 py-2 text-left text-xs font-medium text-ai transition-transform duration-fast hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ai/50"
                        >
                          <Sparkles className="h-4 w-4 shrink-0" aria-hidden />
                          <span>
                            Auto-marked by Face ID —<br />
                            {review} need review
                          </span>
                          <span aria-hidden className="h-2 w-2 rounded-pill bg-attendance-late" />
                        </button>
                      ) : unmarked > 0 ? (
                        <span className="text-xs font-medium text-fg-muted">{unmarked} not marked yet</span>
                      ) : (
                        <span className="flex items-center gap-1 text-xs font-medium text-attendance-present">
                          <Check className="h-3.5 w-3.5" aria-hidden />
                          Everyone is marked
                        </span>
                      )}
                    </>
                  }
                />
              )}
            </Card>
          </StaggerItem>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <SegmentedControl
              options={TABS.map((t) => ({
                value: t,
                label: t === "all" ? "All" : t === "review" ? "Needs Review" : STATUS_META[t].label,
                count: r ? tabCount(t) : null,
                tone: t === "review" ? ("late" as const) : undefined,
              }))}
              value={tab}
              onChange={(t) => update({ tab: t === "all" ? "" : t })}
              size="md"
              variant="pills"
              ariaLabel="Show students"
            />
            <div className="flex gap-2">
              <Button permission="attendance.create" shape="pill" onClick={markAllPresent} disabled={!entries.length || date > today}>
                <Check aria-hidden />
                Mark all present
              </Button>
              <Button variant="outline" shape="pill" onClick={undo} disabled={!history.length}>
                <RotateCcw aria-hidden />
                Undo
              </Button>
            </div>
          </div>

          <div className="grid items-start gap-grid xl:grid-cols-form-aside">
            <section aria-label="Students" className="min-w-0">
              {reg.isPending ? (
                <div className="grid gap-grid sm:grid-cols-2 2xl:grid-cols-3">{Array.from({ length: 9 }, (_, i) => <StudentAttendanceCardSkeleton key={i} />)}</div>
              ) : visible.length === 0 ? (
                <Card className="p-card">
                  <EmptyState
                    icon={UsersRound}
                    compact
                    title={tab === "review" ? "Nothing left to review" : "No students in this list"}
                    action={
                      <Button variant="outline-primary" shape="pill" onClick={() => update({ tab: "" })}>
                        Show all
                      </Button>
                    }
                  />
                </Card>
              ) : (
                <ul className="grid gap-grid sm:grid-cols-2 2xl:grid-cols-3">
                  {visible.map((e: RegisterEntry) => {
                    const m = markOf(e.student.id);
                    return (
                      <motion.li key={e.student.id} layout="position">
                        <StudentAttendanceCard
                          name={e.student.name}
                          photoUrl={e.student.photoUrl}
                          roll={e.student.roll}
                          checkInAt={e.record.checkInAt}
                          method={e.record.method}
                          status={m.status}
                          variant={variantOf(m)}
                          note={e.record.note}
                          parentNotifiedAt={m.status === "absent" ? e.record.parentNotifiedAt : null}
                          selected={selected === e.student.id}
                          edited={Boolean(overrides[e.student.id]) && (overrides[e.student.id].status !== e.record.status || overrides[e.student.id].review !== e.record.needsReview)}
                          onSelect={() => setSelected(e.student.id)}
                          onStatusChange={(s) => setStatus(e.student.id, s)}
                        />
                      </motion.li>
                    );
                  })}
                </ul>
              )}
            </section>
            <aside className="space-y-grid" aria-label="Class details">
              {r && <PeriodCard sectionId={r.section.sectionId} date={date} />}
              <SpotlightCard studentId={selected} />
              {r && <RegisterSuggestionCard sectionId={r.section.sectionId} />}
            </aside>
          </div>
        </Stagger>
      )}

      <UnsavedChangesBar
        visible={dirty}
        message={`${changed.length} unsaved ${changed.length === 1 ? "change" : "changes"}`}
        onDiscard={() => {
          timers.current.forEach((t) => window.clearTimeout(t));
          setOverrides({});
          setHistory([]);
        }}
        onSave={saveAll}
        saving={save.isPending}
      />

      <ConfirmDialog
        open={blocker.state === "blocked"}
        onOpenChange={(o) => !o && blocker.state === "blocked" && blocker.reset()}
        variant="danger"
        title="Leave without saving?"
        description="Your changes to this register will be lost."
        confirmLabel="Leave"
        cancelLabel="Stay"
        onConfirm={() => blocker.state === "blocked" && blocker.proceed()}
      />
      <ConfirmDialog
        open={pendingDate !== null}
        onOpenChange={(o) => !o && setPendingDate(null)}
        variant="danger"
        title="Switch day without saving?"
        description="Your changes to this register will be lost."
        confirmLabel="Discard changes"
        cancelLabel="Stay"
        onConfirm={() => {
          // Same page, new search params: the route guard doesn't apply.
          if (pendingDate) update({ date: pendingDate === today ? "" : pendingDate });
          setPendingDate(null);
        }}
      />

      {printing && r && (
        <PrintTable
          title={`Register — ${r.section.className} · Section ${r.section.section}`}
          subtitle={`${formatDayLong(date)} · Class teacher: ${r.teacher?.name ?? "—"}`}
          summary={[
            { label: "Present", value: counts.present },
            { label: "Late", value: counts.late },
            { label: "Absent", value: counts.absent },
            { label: "Excused", value: counts.excused },
            { label: "Attendance", value: `${pct}%` },
          ]}
          headers={["Roll", "Name", "Status", "Check-in", "Method"]}
          rows={entries.map((e) => {
            const m = markOf(e.student.id);
            return [e.student.roll, e.student.name, m.status ? STATUS_META[m.status].label : "Not marked", e.record.checkInAt ? formatTime(e.record.checkInAt) : "", e.record.method ? METHOD_LABEL[e.record.method] : ""];
          })}
        />
      )}
    </div>
  );
}
