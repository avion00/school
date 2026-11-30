import { useCallback, useMemo, useState } from "react";
import { ArrowRight, BarChart3, Bell, CalendarCheck, CalendarDays, Check, CheckCircle2, CircleAlert, Clock, GraduationCap, Printer, Send, Smartphone, TreePalm, UsersRound, Wand2 } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";

import { ExamPage } from "@/components/exams/ExamPage";
import { ExamSwitcher } from "@/components/exams/ExamSwitcher";
import { asColumn, asLesson, formatDay, formatRange, formatWeekday } from "@/components/exams/meta";
import { PrintTable } from "@/components/print/PrintTable";
import { LessonBlock, SubjectDot } from "@/components/timetable/LessonBlock";
import { type GridTarget, type TimetableDragItem } from "@/components/timetable/dndContext";
import { TimetableDnd } from "@/components/timetable/TimetableDnd";
import { TimetableGrid, type TimetableGridRow } from "@/components/timetable/TimetableGrid";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { PhonePreview } from "@/components/ui/PhonePreview";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { RuleToggleRow } from "@/components/ui/RuleToggleRow";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { Switch } from "@/components/ui/switch";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useMoveRoutineEntry, usePublishRoutine, useRegenerateRoutine, useRoutine, useSetExamShift } from "@/hooks/exams/useExamWorkflows";
import { usePrint } from "@/hooks/usePrint";
import { useUrlState } from "@/hooks/useUrlState";
import { formatTime } from "@/lib/attendance";
import { cn } from "@/lib/utils";
import { examService } from "@/services/examService";
import type { RoutineView } from "@/types/exam";
import { schoolName } from "@/services/branding";

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Couldn't do that. Please try again.");
/** "10:00" → "10:00", "13:00" → "1:00". */
const clock = (t: string) => formatTime(t).replace(/ (AM|PM)$/, "");
const GROUPS = [
  { value: "upper", label: "6–10", test: (g: number) => g >= 6 },
  { value: "lower", label: "1–5", test: (g: number) => g <= 5 },
  { value: "all", label: "All", test: () => true },
] as const;

/** Exams › Routine (design image 5). */
export function RoutinePage() {
  const { examId = "" } = useParams();
  const q = useRoutine(examId);
  if (q.isPending) return <PageSkeleton variant="detail" />;
  if (q.isError || !q.data)
    return (
      <Card className="p-card">
        <ErrorState onRetry={() => void q.refetch()} />
      </Card>
    );
  return <Routine view={q.data} />;
}

function Routine({ view }: { view: RoutineView }) {
  const examId = view.exam.id;
  const navigate = useNavigate();
  const [url, setUrl] = useUrlState({ classes: "" });
  const move = useMoveRoutineEntry();
  const regenerate = useRegenerateRoutine();
  const publish = usePublishRoutine();
  const shift = useSetExamShift();
  const { printing, print } = usePrint();
  const [confirm, setConfirm] = useState<"regenerate" | "publish" | null>(null);
  const [audience, setAudience] = useState({ parents: true, students: true });
  const [wave, setWave] = useState(0);
  const [previewClass, setPreviewClass] = useState(view.classes.find((c) => c.grade === 8)?.id ?? view.classes[0]?.id ?? "");

  const group = GROUPS.find((g) => g.value === url.classes) ?? GROUPS[0];
  const grouped = view.classes.filter((c) => group.test(c.grade));
  // Phones show one class at a time (a day-by-day list) instead of a wide grid.
  const phone = useMediaQuery("(max-width: 639px)");
  const classes = phone ? view.classes.filter((c) => c.id === previewClass) : grouped.length ? grouped : view.classes;
  const byCell = useMemo(() => new Map(view.entries.map((e) => [`${e.date}|${e.classId}`, e])), [view.entries]);
  const byId = useMemo(() => new Map(view.entries.map((e) => [e.id, e])), [view.entries]);
  const columns = classes.map((c, i) => asColumn(c.id, c.name, i));
  const rows: TimetableGridRow[] = view.days.map((d) => ({ id: d.date, label: formatWeekday(d.date), ariaLabel: `${formatWeekday(d.date)}${d.open ? "" : `, ${d.reason}`}` }));
  const lessonAt = useCallback(
    (date: string, classId: string) => {
      const e = byCell.get(`${date}|${classId}`);
      return e ? asLesson({ id: e.id, subject: e.subject, rowKey: date, colKey: classId, label: classId }) : null;
    },
    [byCell],
  );
  const openDays = new Set(view.days.filter((d) => d.open).map((d) => d.date));
  const detail = (id: string) => {
    const e = byId.get(id);
    if (!e) return "";
    // A practical block carries a tag, so it drops the (shared) time to fit.
    return e.isPractical ? `${e.fullMarks}` : `${clock(e.start)}–${clock(e.end)} · ${e.fullMarks}`;
  };

  const validate = useCallback(
    (item: TimetableDragItem, t: GridTarget) => {
      if (item.kind !== "lesson") return { verdict: "blocked" as const, reason: "Drag a paper" };
      const e = byId.get(item.lessonId);
      if (!e) return { verdict: "blocked" as const, reason: "Paper not found" };
      if (t.slotId !== e.classId) return { verdict: "blocked" as const, reason: "A paper stays with its class — move it to another day" };
      const c = examService.checkRoutineMove(examId, e.id, t.rowId);
      return { verdict: c.verdict, reason: c.reason };
    },
    [byId, examId],
  );
  const onDrop = useCallback(
    (item: TimetableDragItem, t: GridTarget) => {
      if (item.kind !== "lesson") return;
      move.mutate({ examId, entryId: item.lessonId, date: t.rowId }, { onError: (e) => toast.error(errorText(e)) });
    },
    [examId, move],
  );
  const describe = (item: TimetableDragItem) => (item.kind === "lesson" ? `${byId.get(item.lessonId)?.subject.name ?? "Paper"} (Class ${byId.get(item.lessonId)?.classId.slice(1)})` : "paper");

  const runRegenerate = () =>
    regenerate.mutate(examId, {
      onSuccess: (n) => {
        setWave((w) => w + 1);
        setConfirm(null);
        if (!n) {
          toast.info("Nothing to schedule yet — set up the exam's classes and subjects first.", { action: { label: "Set up", onClick: () => navigate(`/exams/${examId}/setup`) } });
          return;
        }
        toast.success(`Routine regenerated: ${n} papers placed with no clashes.`);
      },
      onError: (e) => toast.error(errorText(e)),
    });

  const preview = view.entries.filter((e) => e.classId === previewClass).sort((a, b) => a.date.localeCompare(b.date));
  const hasEntries = view.entries.length > 0;
  const subjects = [...new Map(view.entries.map((e) => [e.subject.id, e.subject])).values()].sort((a, b) => a.colorIndex - b.colorIndex);
  const strip = "flex items-center gap-2 text-sm text-fg";
  const divider = <span aria-hidden className="hidden h-5 w-px bg-border lg:block" />;

  return (
    <ExamPage
      title="Exam Routine"
      description="Generated automatically — drag to adjust, then publish."
      crumbs={[{ label: "Routine" }]}
      actions={
        <>
          <ExamSwitcher examId={examId} className="w-44" />
          <Button variant="outline" size="lg" shape="pill" onClick={print} disabled={!hasEntries}>
            <Printer aria-hidden />
            Print
          </Button>
          <Button permission="exams.approve" variant="ai" size="lg" shape="pill" loading={regenerate.isPending} onClick={() => (view.published ? setConfirm("regenerate") : runRegenerate())}>
            <Wand2 aria-hidden />
            {hasEntries ? "Regenerate" : "Generate"}
          </Button>
          <Button permission="exams.approve" size="lg" shape="pill" disabled={!hasEntries} onClick={() => setConfirm("publish")}>
            <Send aria-hidden />
            {view.published ? "Publish Again" : "Publish Routine"}
          </Button>
        </>
      }
    >
      <Stagger className="space-y-grid">
        <StaggerItem>
          <Card className="px-card py-2.5">
            <ul className="flex flex-wrap items-center gap-x-5 gap-y-2" aria-label="Routine checks">
              <li className={strip}>
                <CalendarDays className="h-5 w-5" aria-hidden />
                {formatRange(view.exam.startDate, view.exam.endDate)} · {view.checks.examDays} exam days
              </li>
              {divider}
              <li className={strip}>
                <CheckCircle2 className="h-5 w-5" aria-hidden />1 exam per day per class
                {view.checks.onePerDay ? <Check className="h-4 w-4 text-success" aria-label="Yes" /> : <CircleAlert className="h-4 w-4 text-danger" aria-label="No" />}
              </li>
              {view.checks.holidays.length > 0 && (
                <>
                  {divider}
                  <li className={strip}>
                    <TreePalm className="h-5 w-5" aria-hidden />
                    Holidays skipped: {view.checks.holidays.map((h) => `${formatDay(h.date)} (${h.reason})`).join(", ")}
                  </li>
                </>
              )}
              <li className="ml-auto">
                <StatusChip tone={view.checks.clashes.length ? "danger" : "success"} size="md" className="gap-1.5 px-4">
                  {view.checks.clashes.length ? <CircleAlert className="h-4 w-4" aria-hidden /> : <Check className="h-4 w-4" aria-hidden />}
                  {view.checks.clashes.length ? `${view.checks.clashes.length} clashes` : "No clashes"}
                </StatusChip>
              </li>
              <li>
                <StatusChip tone={view.published ? "success" : "danger"} size="md" className="gap-1.5 px-4" aria-live="polite">
                  <Smartphone className="h-4 w-4" aria-hidden />
                  <span className="text-fg">Published to parents:</span> {view.published ? "Yes" : "No"}
                </StatusChip>
              </li>
            </ul>
          </Card>
        </StaggerItem>

        <StaggerItem>
          <Card
            title="Routine"
            wrapHeader
            icon={CalendarCheck}
            bodyClassName="mt-2"
            actions={
              <div className="flex flex-wrap items-center justify-end gap-3">
                {phone ? (
                  <PremiumSelect aria-label="Class shown" size="pill" className="w-32 [&_button]:h-8" value={previewClass} onChange={setPreviewClass} options={view.classes.map((c) => ({ value: c.id, label: c.name }))} />
                ) : (
                  <SegmentedControl ariaLabel="Classes shown" size="xs" value={group.value} onChange={(v) => setUrl({ classes: v === "upper" ? "" : v })} options={GROUPS.map((g) => ({ value: g.value, label: g.value === "all" ? "All" : `Classes ${g.label}` }))} />
                )}
                <label className="flex items-center gap-2 text-sm text-fg">
                  <Switch checked={view.exam.shift === "morning"} onCheckedChange={(morning) => shift.mutate({ examId, morning }, { onError: (e) => toast.error(errorText(e)) })} aria-label="Morning shift" />
                  {view.exam.shift === "morning" ? "Morning shift (7:00)" : "Day shift (10:00)"}
                </label>
              </div>
            }
          >
            {!hasEntries ? (
              <EmptyState icon={Wand2} title="No routine yet" description="Generate one: one paper per class per day, hard subjects apart, holidays skipped." action={<Button permission="exams.approve" shape="pill" onClick={runRegenerate}>Generate routine</Button>} />
            ) : (
              <>
                <ul className="mb-2 flex flex-wrap justify-end gap-x-4 gap-y-1 text-xs text-fg" aria-label="Subjects">
                  {subjects.map((s) => (
                    <li key={s.id} className="flex items-center gap-1.5">
                      <SubjectDot colorIndex={s.colorIndex} />
                      {s.name}
                    </li>
                  ))}
                </ul>
                <p className="sr-only">Drag a paper to another day to move it; it swaps with the paper there. Space picks up with the keyboard.</p>
                <TimetableDnd
                  validate={validate}
                  onDrop={onDrop}
                  renderOverlay={(item) =>
                    item.kind === "lesson" && byId.get(item.lessonId) ? (
                      <LessonBlock lesson={asLesson({ id: item.lessonId, subject: byId.get(item.lessonId)!.subject, rowKey: "", colKey: "", label: "" })} density="compact" layout="inline" ghost detail={detail(item.lessonId)} showRoom={false} className="h-8 px-2" />
                    ) : null
                  }
                  describeTarget={(t) => `${formatWeekday(t.rowId)}`}
                  describeItem={describe}
                >
                  <TimetableGrid
                    key={`${wave}-${phone ? previewClass : group.value}`}
                    caption={`${view.exam.name} routine: dates by class`}
                    columns={columns}
                    rows={rows}
                    rowHeaderLabel="Date"
                    showRowHeaderLabel
                    rowHeaderWidth="minmax(7rem, 8rem)"
                    density="compact"
                    ruled
                    tight
                    blockLayout="inline"
                    columnLabel={(slot) => ({ title: slot.name, aria: slot.name })}
                    lessonAt={lessonAt}
                    isOpen={(date) => openDays.has(date)}
                    closedRowLabel={(date) => {
                      const day = view.days.find((d) => d.date === date);
                      return day && !day.open ? (day.reason === "Saturday" ? "Holiday" : day.reason) : undefined;
                    }}
                    lessonDetail={(l) => detail(l.id)}
                    lessonTag={(l) => (byId.get(l.id)?.isPractical ? "Practical" : undefined)}
                    editable
                    emptyCell="blank"
                  />
                </TimetableDnd>
              </>
            )}
          </Card>
        </StaggerItem>

        <div className="grid gap-grid lg:grid-cols-2 min-[1360px]:grid-cols-[minmax(0,11fr)_minmax(0,8fr)_minmax(0,8fr)]">
          <StaggerItem>
            <Card title="Gaps Between Hard Subjects" icon={BarChart3} className="h-full">
              <div className="grid grid-cols-3 divide-x divide-border">
                {view.gaps
                  .filter((g) => classes.some((c) => c.id === g.classId) && g.gaps.length)
                  .slice(0, 3)
                  .map((g, i) => (
                    <div key={g.classId} className={cn("min-w-0", i > 0 ? "pl-2" : "", i < 2 && "pr-2")}>
                      <p className="mb-1.5 border-b border-border pb-1 text-sm font-semibold text-fg">{g.className}</p>
                      <ul className="space-y-2 text-2xs">
                        {g.gaps.map((x) => (
                          <li key={`${x.from}-${x.to}`} className="flex items-center gap-1">
                            <span className="flex-1 truncate text-fg">
                              {x.from} → {x.to}
                            </span>
                            <span className={cn("whitespace-nowrap tabular", x.ok ? "text-fg" : "font-semibold text-warning")}>
                              {x.days} {x.days === 1 ? "day" : "days"}
                            </span>
                            {x.ok ? <Check className="h-3.5 w-3.5 shrink-0 text-success" aria-label="OK" /> : <CircleAlert className="h-3.5 w-3.5 shrink-0 text-warning" aria-label={`Closer than ${view.rules.gapDays} days`} />}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
              </div>
              <p className="sr-only">At least {view.rules.gapDays} days between the hard subjects.</p>
            </Card>
          </StaggerItem>
          <StaggerItem>
            <Card title="Exam Day Bell Schedule" icon={Clock} className="h-full" arrow={{ label: "Open the bell schedule", to: "/timetable/bell-schedule?schedule=bell-exam" }}>
              <div className="flex justify-center">
                <StatusChip tone="success" size="md" className="gap-1.5">
                  <CheckCircle2 className="h-4 w-4" aria-hidden />
                  Exam Day schedule applies automatically
                </StatusChip>
              </div>
              <ol className="relative mt-5 flex justify-between" aria-label="Exam day times">
                <span aria-hidden className="absolute left-4 right-4 top-1.5 h-0.5 bg-primary/25" />
                {[
                  { t: view.bell.report, l: "Report" },
                  { t: view.bell.start, l: "Start" },
                  { t: view.bell.end, l: "End" },
                ].map((x) => (
                  <li key={x.l} className="relative flex flex-col items-center">
                    <span className="mb-2 h-3.5 w-3.5 rounded-pill bg-primary ring-4 ring-surface" aria-hidden />
                    <span className="text-base font-semibold tabular text-fg">{clock(x.t)}</span>
                    <span className="text-sm text-fg">{x.l}</span>
                  </li>
                ))}
              </ol>
            </Card>
          </StaggerItem>
          <StaggerItem className="lg:col-span-2 min-[1360px]:col-span-1">
            <Card
              title="Publish Preview"
              icon={Smartphone}
              className="flex h-full flex-col"
              bodyClassName="-mb-card overflow-hidden rounded-b-card"
              actions={<PremiumSelect aria-label="Preview class" size="pill" className="w-28 [&_button]:h-8" value={previewClass} onChange={setPreviewClass} options={view.classes.map((c) => ({ value: c.id, label: c.name }))} />}
            >
              <div className="flex h-full items-stretch gap-3">
                <PhonePreview
                  feature="parent.timetable"
                  cropped
                  className="mx-0 w-36 shrink-0 self-end"
                  label={`What families of Class ${previewClass.slice(1)} will see`}
                  title={
                    <>
                      <GraduationCap className="mx-auto h-5 w-5 text-primary" aria-hidden />
                      <p className="text-xs font-semibold text-fg">{schoolName()}</p>
                      <p className="mt-1.5 text-sm font-bold text-fg">Class {previewClass.slice(1)}</p>
                      <p className="text-2xs text-fg">
                        {view.exam.name} ({formatRange(view.exam.startDate, view.exam.endDate, true)})
                      </p>
                    </>
                  }
                >
                  {preview.map((e) => (
                    <p key={e.id} className="flex items-center gap-1.5 rounded-control bg-surface-muted px-1.5 py-0.5 text-2xs">
                      <SubjectDot colorIndex={e.subject.colorIndex} />
                      <span className="flex-1 truncate text-fg">{formatDay(e.date)}</span>
                      <span className="font-medium text-fg">{e.subject.short}</span>
                    </p>
                  ))}
                </PhonePreview>
                <div className="min-w-0 flex-1 pb-card">
                  <RuleToggleRow icon={Bell} className="gap-2 py-2" title="Notify parents" checked={audience.parents} onCheckedChange={(parents) => setAudience((a) => ({ ...a, parents }))} />
                  <RuleToggleRow icon={UsersRound} className="gap-2 py-2" title="Notify students" checked={audience.students} onCheckedChange={(students) => setAudience((a) => ({ ...a, students }))} />
                  <Button asChild variant="link" size="sm" className="h-auto whitespace-normal px-0 text-left">
                    <Link to={`/exams/${examId}/seating`}>
                      Next: seating & invigilation <ArrowRight aria-hidden />
                    </Link>
                  </Button>
                </div>
              </div>
            </Card>
          </StaggerItem>
        </div>
      </Stagger>

      <ConfirmDialog
        open={confirm === "regenerate"}
        onOpenChange={(o) => !o && setConfirm(null)}
        variant="danger"
        title="Regenerate the published routine?"
        description="Your manual moves are replaced. Families see the new routine once you publish again; the timetable updates now."
        confirmLabel="Regenerate"
        loading={regenerate.isPending}
        onConfirm={runRegenerate}
      />
      <ConfirmDialog
        open={confirm === "publish"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={`Publish the ${view.exam.name} routine?`}
        description={`${audience.parents ? "Parents" : ""}${audience.parents && audience.students ? " and " : ""}${audience.students ? "students" : ""}${audience.parents || audience.students ? " are notified. " : ""}The Exam Day bell schedule is applied to ${view.checks.examDays} days in the timetable.`}
        confirmLabel="Publish"
        loading={publish.isPending}
        onConfirm={() =>
          publish.mutate(
            { examId, ...audience },
            {
              onSuccess: (r) => {
                setConfirm(null);
                toast.success("Routine published.", { description: `Exam Day schedule applied to ${r?.days ?? 0} days in the timetable.` });
              },
              onError: (e) => toast.error(errorText(e)),
            },
          )
        }
      />

      {printing && (
        <PrintTable
          title={`${view.exam.name} — Routine`}
          subtitle={`${formatRange(view.exam.startDate, view.exam.endDate, true)} · ${formatTime(view.exam.startTime)} – ${formatTime(view.exam.endTime)}`}
          headers={["Date", ...view.classes.map((c) => c.name)]}
          rows={view.days.map((d) => [
            formatWeekday(d.date),
            ...view.classes.map((c) => {
              const e = byCell.get(`${d.date}|${c.id}`);
              return d.open ? (e ? `${e.subject.name}${e.isPractical ? " (Practical)" : ""}` : "—") : (d.reason ?? "");
            }),
          ])}
        />
      )}
    </ExamPage>
  );
}
