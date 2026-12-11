import { tenantKey } from "@/lib/tenancy/storage";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock,
  History,
  Lock,
  LockOpen,
  Move,
  Pencil,
  Printer,
  Redo2,
  Send,
  Trash2,
  Undo2,
  UserRound,
} from "lucide-react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";

import { useCan, usePermissions } from "@/components/access/useAccess";
import { PillBarChart } from "@/components/charts/ColumnChart";
import { PageHeader } from "@/components/layout/PageHeader";
import { RegenerateNotice } from "@/components/timetable/RegenerateNotice";
import { TimetablePrintSheet, type PrintCell } from "@/components/timetable/TimetablePrintSheet";
import { BellScheduleEditor } from "@/components/timetable/BellScheduleEditor";
import { ChangeList } from "@/components/timetable/ChangeList";
import { LessonBlock, SubjectDot } from "@/components/timetable/LessonBlock";
import { LessonEditDialog } from "@/components/timetable/LessonEditDialog";
import { AnchoredMenu, LessonPopover, MenuActions, type LessonAction } from "@/components/timetable/LessonPopover";
import { DAY_LONG, DAY_SHORT, shortTeacher, slotShort, slotTime } from "@/components/timetable/meta";
import { PublishDialog } from "@/components/timetable/PublishDialog";
import { SubjectPalette } from "@/components/timetable/SubjectPalette";
import { TimetableDayList } from "@/components/timetable/TimetableDayList";
import { useTimetableDnd, type GridTarget, type TimetableDragItem } from "@/components/timetable/dndContext";
import { TimetableDnd } from "@/components/timetable/TimetableDnd";
import { TimetableGrid, type TimetableGridRow, type TimetableNow } from "@/components/timetable/TimetableGrid";
import { VersionHistoryDrawer, type VersionRow } from "@/components/timetable/VersionHistoryDrawer";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DropdownMenuLabel, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { IconButton } from "@/components/ui/icon-button";
import { KpiCard } from "@/components/ui/KpiCard";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import {
  useAddLesson,
  useClassTimetable,
  useDiscardDraft,
  useEditLesson,
  useHappeningNow,
  useLockLesson,
  useMoveLesson,
  usePublishTimetable,
  useRedoChange,
  useRemoveLesson,
  useRestoreVersion,
  useSwapLessons,
  useTimetableReference,
  useTimetableRules,
  useTimetableVersions,
  useUndoChange,
} from "@/hooks/timetable/useTimetable";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { usePrint } from "@/hooks/usePrint";
import { useSchoolNow } from "@/hooks/useSchoolNow";
import { useUrlState } from "@/hooks/useUrlState";
import { formatTime } from "@/lib/attendance";
import { DEFAULT_TIMETABLE_RULES } from "@/lib/timetable/rulesDefaults";
import { subjectSvgFill } from "@/lib/timetable/subjectColors";
import { SCHOOL_DAYS, schoolDayOf } from "@/lib/timetable/week";
import { cn } from "@/lib/utils";
import { timetableService } from "@/services/timetableService";
import type { ClassTimetable, LessonView, SchoolDay, Slot } from "@/types/timetable";

const lastKey = () => tenantKey("timetable-last-class");

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Couldn't do that. Please try again.");

/** /timetable/class → the class viewed last (or the first one), keeping ?mode. */
export function ClassTimetableRedirect() {
  const ref = useTimetableReference();
  const { check } = usePermissions();
  const [url] = useUrlState({ mode: "view" });
  if (ref.isPending) return <PageSkeleton variant="detail" />;
  let last: string | null = null;
  try {
    last = window.localStorage.getItem(lastKey());
  } catch {
    last = null;
  }
  // Open a class this user may see (a parent: their child's).
  const sections = (ref.data?.sections ?? []).filter((s) => check("timetable.view", { sectionId: s.id }));
  const target = sections.find((s) => `${s.classId}/${s.id}` === last) ?? sections.find((s) => s.grade === 8) ?? sections[0];
  if (!target) return <Card className="p-card"><EmptyState icon={CalendarDays} title="No classes yet" description="Add classes and teaching assignments first." /></Card>;
  return <Navigate to={`/timetable/class/${target.classId}/${target.id}${url.mode === "edit" ? "?mode=edit" : ""}`} replace />;
}

/** Timetable › Class Timetable (design image 2): view, or edit with drag-and-drop. */
export function ClassTimetablePage() {
  const { classId = "", sectionId = "" } = useParams();
  const canEdit = useCan("timetable.edit");
  const mode = canEdit ? "edit" : "view";
  const query = useClassTimetable(classId, sectionId, mode);
  const navigate = useNavigate();

  useEffect(() => {
    try {
      if (query.data) window.localStorage.setItem(lastKey(), `${query.data.section.classId}/${query.data.section.id}`);
    } catch {
      // Remembering the class is a convenience only.
    }
  }, [query.data]);

  if (query.isPending) return <PageSkeleton variant="detail" />;
  if (query.isError)
    return (
      <Card className="p-card">
        <ErrorState onRetry={() => void query.refetch()} />
      </Card>
    );
  if (!query.data)
    return (
      <Card className="p-card">
        <EmptyState
          icon={CalendarDays}
          title="No timetable yet"
          description="Generate one from the teaching assignments — it takes a few seconds."
          action={<Button permission="timetable.create" shape="pill" onClick={() => navigate("/timetable/generate")}>Generate timetable</Button>}
        />
      </Card>
    );
  return <ClassTimetableView data={query.data} mode={mode} />;
}

/* ── View ─────────────────────────────────────────────────────────────── */

interface ViewProps {
  data: ClassTimetable;
  mode: "view" | "edit";
}

function ClassTimetableView(props: ViewProps) {
  const { data, mode } = props;
  const add = useAddLesson();
  const move = useMoveLesson();
  const editing = mode === "edit";

  const validate = useCallback(
    (item: TimetableDragItem, t: GridTarget) => {
      const cell = { day: Number(t.rowId) as SchoolDay, slotId: t.slotId };
      return item.kind === "lesson" ? timetableService.checkMove(item.lessonId, cell) : timetableService.checkAdd(data.section.id, item.subjectId, cell);
    },
    [data.section.id],
  );
  const lessonById = useMemo(() => new Map(data.lessons.map((l) => [l.id, l])), [data.lessons]);
  const subjectById = useMemo(() => new Map(data.subjectCounts.map((s) => [s.subject.id, s.subject])), [data.subjectCounts]);
  const columns = useMemo(() => [...data.schedule.slots].sort((a, b) => a.order - b.order), [data.schedule.slots]);

  const onDrop = useCallback(
    (item: TimetableDragItem, t: GridTarget) => {
      const cell = { day: Number(t.rowId) as SchoolDay, slotId: t.slotId };
      if (item.kind === "lesson") move.mutate({ lessonId: item.lessonId, target: cell }, { onError: (e) => toast.error(errorText(e)) });
      else add.mutate({ sectionId: data.section.id, subjectId: item.subjectId, ...cell }, { onError: (e) => toast.error(errorText(e)) });
    },
    [add, data.section.id, move],
  );

  const classSlots = columns.filter((c) => c.type === "class");
  const describeTarget = useCallback(
    (t: GridTarget) => {
      const slot = classSlots.find((s) => s.id === t.slotId);
      return `${DAY_LONG[Number(t.rowId) as SchoolDay]} ${slot ? slotShort(slot, classSlots) : t.slotId}`;
    },
    [classSlots],
  );
  const describeItem = useCallback(
    (item: TimetableDragItem) => (item.kind === "lesson" ? (lessonById.get(item.lessonId)?.subject.name ?? "Lesson") : `new ${subjectById.get(item.subjectId)?.name ?? "lesson"}`),
    [lessonById, subjectById],
  );
  const renderOverlay = useCallback(
    (item: TimetableDragItem) => {
      if (item.kind === "lesson") {
        const l = lessonById.get(item.lessonId);
        return l ? <LessonBlock lesson={l} ghost className="h-16" /> : null;
      }
      const s = subjectById.get(item.subjectId);
      return s ? <LessonBlock ghost className="h-16" lesson={{ ...data.lessons[0], id: "ghost", subjectId: s.id, subject: s, teacher: null, room: null, locked: false, conflict: null, adjustment: null }} secondary="none" /> : null;
    },
    [data.lessons, lessonById, subjectById],
  );

  if (!editing) return <Body {...props} columns={columns} />;
  return (
    <TimetableDnd validate={validate} onDrop={onDrop} renderOverlay={renderOverlay} describeTarget={describeTarget} describeItem={describeItem}>
      <Body {...props} columns={columns} />
    </TimetableDnd>
  );
}

function Body({ data, mode, columns }: ViewProps & { columns: Slot[] }) {
  const canEdit = useCan("timetable.edit");
  const navigate = useNavigate();
  const editing = mode === "edit";
  const dnd = useTimetableDnd();
  const reference = useTimetableReference();
  const rules = useTimetableRules();
  const versions = useTimetableVersions();
  const nowQuery = useHappeningNow();
  const schoolNow = useSchoolNow(30_000);
  const today = schoolDayOf(schoolNow);
  const phone = useMediaQuery("(max-width: 767px)");
  const { printing, print } = usePrint();

  const add = useAddLesson();
  const move = useMoveLesson();
  const swap = useSwapLessons();
  const edit = useEditLesson();
  const lock = useLockLesson();
  const remove = useRemoveLesson();
  const undo = useUndoChange();
  const redo = useRedoChange();
  const discard = useDiscardDraft();
  const publish = usePublishTimetable();
  const restore = useRestoreVersion();

  const [popover, setPopover] = useState<{ lesson: LessonView; anchor: HTMLElement } | null>(null);
  const [addMenu, setAddMenu] = useState<{ target: GridTarget; anchor: HTMLElement } | null>(null);
  const [editing_, setEditing] = useState<LessonView | null>(null);
  const [swapFrom, setSwapFrom] = useState<LessonView | null>(null);
  const [removing, setRemoving] = useState<LessonView | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [brush, setBrush] = useState<string | null>(null);
  const [teacherFilter, setTeacherFilter] = useState("all");
  const [roomFilter, setRoomFilter] = useState("all");
  const [phoneDay, setPhoneDay] = useState<SchoolDay>(today ?? 0);
  const [restoring, setRestoring] = useState<string | null>(null);

  const sectionId = data.section.id;
  const classSlots = columns.filter((c) => c.type === "class");
  const byCell = useMemo(() => new Map(data.lessons.map((l) => [`${l.day}|${l.slotId}`, l])), [data.lessons]);
  const lessonAt = useCallback((rowId: string, slotId: string) => byCell.get(`${rowId}|${slotId}`) ?? null, [byCell]);
  const isOpen = useCallback((rowId: string, slotId: string) => data.slotsByDay[Number(rowId) as SchoolDay]?.some((s) => s.id === slotId) ?? false, [data.slotsByDay]);
  const when = (l: { day: SchoolDay; slotId: string }) => {
    const slot = data.slotsByDay[l.day]?.find((s) => s.id === l.slotId);
    return slot ? `${DAY_LONG[l.day]} · ${slotShort(slot, data.slotsByDay[l.day])} · ${slotTime(slot)}` : DAY_LONG[l.day];
  };

  const rows: TimetableGridRow[] = SCHOOL_DAYS.map((d) => ({ id: String(d), label: DAY_SHORT[d], sub: d === today ? "Today" : undefined, ariaLabel: DAY_LONG[d], current: d === today }));

  const n = nowQuery.data;
  const now: TimetableNow | null =
    n?.slot && today !== null && n.isSchoolDay && columns.some((c) => c.id === n.slot?.id)
      ? { slotId: n.slot.id, progress: n.progress, label: formatTime(`${String(schoolNow.getHours()).padStart(2, "0")}:${String(schoolNow.getMinutes()).padStart(2, "0")}`), rowId: String(today) }
      : null;

  const teacherIds = [...new Set(data.lessons.map((l) => l.teacherId).filter((x): x is string => Boolean(x)))];
  const roomIds = [...new Set(data.lessons.map((l) => l.roomId).filter((x): x is string => Boolean(x)))];
  const dimmed = teacherFilter === "all" && roomFilter === "all" ? undefined : (l: LessonView) => (teacherFilter !== "all" && l.teacherId !== teacherFilter) || (roomFilter !== "all" && l.roomId !== roomFilter);

  const openSlots = SCHOOL_DAYS.reduce<number>((sum, d) => sum + (data.slotsByDay[d]?.length ?? 0), 0);
  const errors = data.conflicts.filter((c) => c.severity === "error");
  const canRedo = editing && timetableService.canRedo(sectionId);

  /* Keyboard: Ctrl+Z / Ctrl+Shift+Z (Ctrl+Y) in edit mode; Esc leaves swap mode. */
  useEffect(() => {
    if (!editing) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.isContentEditable || ["INPUT", "TEXTAREA"].includes(target.tagName))) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        if (data.changes.length) undo.mutate({ sectionId });
      } else if (mod && (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey))) {
        e.preventDefault();
        if (timetableService.canRedo(sectionId)) redo.mutate(sectionId);
      } else if (e.key === "Escape") setSwapFrom(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editing, data.changes.length, redo, sectionId, undo]);

  const run = (p: Promise<unknown>, ok?: string) =>
    p.then(() => ok && toast.success(ok)).catch((e: unknown) => toast.error(errorText(e)));

  const onLessonClick = (lesson: LessonView, anchor: HTMLElement) => {
    if (swapFrom) {
      if (swapFrom.id !== lesson.id) void run(swap.mutateAsync({ a: swapFrom.id, b: lesson.id }), `Swapped ${swapFrom.subject.name} and ${lesson.subject.name}.`);
      setSwapFrom(null);
      return;
    }
    setPopover({ lesson, anchor });
  };
  const onEmptyClick = (target: GridTarget, anchor: HTMLElement) => {
    if (!editing) return;
    if (swapFrom) {
      void run(move.mutateAsync({ lessonId: swapFrom.id, target: { day: Number(target.rowId) as SchoolDay, slotId: target.slotId } }));
      setSwapFrom(null);
      return;
    }
    if (brush) {
      void run(add.mutateAsync({ sectionId, subjectId: brush, day: Number(target.rowId) as SchoolDay, slotId: target.slotId }));
      return;
    }
    setAddMenu({ target, anchor });
  };

  const lessonActions = (l: LessonView): LessonAction[] =>
    editing
      ? [
          { id: "edit", label: "Edit teacher / room…", icon: Pencil, onSelect: () => setEditing(l) },
          { id: "move", label: "Move with keyboard", icon: Move, disabled: Boolean(l.locked) || !dnd, onSelect: () => dnd?.pick({ kind: "lesson", lessonId: l.id }, { rowId: String(l.day), slotId: l.slotId }) },
          { id: "swap", label: "Swap with another lesson…", icon: ArrowLeftRight, disabled: Boolean(l.locked), onSelect: () => setSwapFrom(l) },
          { id: "lock", label: l.locked ? "Unlock" : "Lock (keep when regenerating)", icon: l.locked ? LockOpen : Lock, onSelect: () => void run(lock.mutateAsync({ id: l.id, locked: !l.locked })) },
          { id: "remove", label: "Remove", icon: Trash2, tone: "danger", separated: true, disabled: Boolean(l.locked), onSelect: () => setRemoving(l) },
        ]
      : [
          ...(l.teacher ? [{ id: "teacher", label: `${shortTeacher(l.teacher.name)}'s timetable`, icon: UserRound, onSelect: () => navigate(`/timetable/teachers?teacher=${l.teacher?.id}`) }] : []),
        ];

  /* Weekly balance: periods per day, stacked by subject. */
  const balance = SCHOOL_DAYS.map((d) => {
    const own = data.lessons.filter((l) => l.day === d);
    const bySubject = new Map<string, { label: string; value: number; colorIndex: number }>();
    for (const l of own) {
      const cur = bySubject.get(l.subjectId) ?? { label: l.subject.name, value: 0, colorIndex: l.subject.colorIndex };
      cur.value++;
      bySubject.set(l.subjectId, cur);
    }
    return {
      label: DAY_SHORT[d],
      fullLabel: DAY_LONG[d],
      value: own.length,
      stack: [...bySubject.entries()].map(([key, v]) => ({ key, label: v.label, value: v.value, fillClassName: subjectSvgFill(v.colorIndex) })),
    };
  });

  const versionsList: VersionRow[] | undefined = versions.data;
  const placed = data.subjectCounts.reduce((n, x) => n + Math.min(x.placed, x.required), 0);
  const required = data.subjectCounts.reduce((n, x) => n + x.required, 0);
  const short = data.subjectCounts.filter((x) => x.placed < x.required);

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        breadcrumbs={[{ label: "Timetable", to: "/timetable" }, { label: "Class Timetable", to: "/timetable/class" }, { label: data.section.short }]}
        title={
          <span className="flex flex-wrap items-center gap-3">
            Class {data.section.short}
            <StatusChip tone={data.isDraft ? "warning" : "success"} dot>
              {data.isDraft ? `Draft · v${data.version.number}` : `Published · v${data.published.number}`}
            </StatusChip>
            {data.needsReview && (
              <StatusChip tone="warning" title="The bell schedule changed. Check this class's periods, then publish.">
                Needs review
              </StatusChip>
            )}
          </span>
        }
        description={
          <span>
            {data.classTeacher ? <>Class teacher {data.classTeacher.name}</> : "No class teacher yet"} ·{" "}
            {canEdit ? (
              <button type="button" onClick={() => setBellOpen(true)} className="font-medium text-fg underline decoration-border decoration-dotted underline-offset-4 hover:text-primary">
                {data.schedule.name} bell schedule
              </button>
            ) : (
              <>{data.schedule.name} bell schedule</>
            )}
            {canEdit && (
              <>
                {" · "}
                <Link to={`/academics/classes/${data.section.classId}/sections/${data.section.id}`} className="font-medium text-primary hover:underline">
                  Edit class
                </Link>
              </>
            )}
          </span>
        }
        actions={
          <>
            <ClassPicker current={`${data.section.classId}/${data.section.id}`} />
            {canEdit && (
              <Button variant="outline" size="lg" shape="pill" onClick={() => setBellOpen(true)}>
                <Clock aria-hidden />
                Edit Times
              </Button>
            )}
            <Button variant="outline" size="lg" shape="pill" onClick={print}>
              <Printer aria-hidden />
              Print
            </Button>
            <Button variant="outline" size="lg" shape="pill" onClick={() => setHistoryOpen(true)}>
              <History aria-hidden />
              History
            </Button>
            {editing && (
              <Button permission="timetable.approve" size="lg" shape="pill" disabled={!data.changes.length} onClick={() => setPublishOpen(true)}>
                <Send aria-hidden />
                {data.changes.length ? `Publish ${data.changes.length} ${data.changes.length === 1 ? "Change" : "Changes"}` : "Published"}
              </Button>
            )}
          </>
        }
      />

      <Stagger className="space-y-grid">
        <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
          <StaggerItem>
            <KpiCard highlighted label="Periods This Week" value={data.lessons.length} footer={<span className="text-body text-primary-foreground/80">{Math.max(0, openSlots - data.lessons.length)} free of {openSlots}</span>} />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              label="Subjects"
              value={data.subjectCounts.length}
              footer={<span className={cn("text-body", short.length ? "text-warning" : "text-fg-muted")}>{short.length ? `${short.length} short of periods (${placed}/${required})` : "Every period placed"}</span>}
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard label="Teachers" value={teacherIds.length} footer={<span className="text-body text-fg-muted">{data.classTeacher ? `Class teacher ${shortTeacher(data.classTeacher.name)}` : "Teaching this class"}</span>} />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              label="Conflicts"
              value={errors.length}
              footer={
                errors.length ? (
                  <span className="text-body text-danger">Click the red lessons to fix them</span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-body text-success">
                    <CheckCircle2 className="h-4 w-4" aria-hidden />
                    All clear
                  </span>
                )
              }
            />
          </StaggerItem>
        </div>

        <RegenerateNotice sectionId={sectionId} />

        {swapFrom && (
          <Callout tone="info" title={`Swap ${swapFrom.subject.name} (${when(swapFrom)})`} actions={<Button size="sm" variant="outline" shape="pill" onClick={() => setSwapFrom(null)}>Cancel</Button>}>
            Click the lesson to swap with, or a free period to move it there. Press Esc to cancel.
          </Callout>
        )}

        <StaggerItem>
          <Card
            title="Weekly Timetable"
            subtitle={editing ? "Drag a lesson to move or swap · click a free period to add · click a lesson to edit" : `${data.schedule.name} bell schedule`}
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <PremiumSelect
                  aria-label="Highlight a teacher"
                  size="pill"
                  className="w-44"
                  value={teacherFilter}
                  onChange={setTeacherFilter}
                  options={[{ value: "all", label: "All teachers" }, ...teacherIds.map((id) => ({ value: id, label: data.lessons.find((l) => l.teacherId === id)?.teacher?.name ?? id }))]}
                />
                <PremiumSelect
                  aria-label="Highlight a room"
                  size="pill"
                  className="w-36"
                  value={roomFilter}
                  onChange={setRoomFilter}
                  options={[{ value: "all", label: "All rooms" }, ...roomIds.map((id) => ({ value: id, label: data.lessons.find((l) => l.roomId === id)?.room?.name ?? id }))]}
                />
                {editing && (
                  <div className="flex items-center gap-1">
                    <IconButton icon={Undo2} size="sm" variant="outline" label="Undo (Ctrl+Z)" disabled={!data.changes.length || undo.isPending} onClick={() => undo.mutate({ sectionId })} />
                    <IconButton icon={Redo2} size="sm" variant="outline" label="Redo (Ctrl+Shift+Z)" disabled={!canRedo || redo.isPending} onClick={() => redo.mutate(sectionId)} />
                  </div>
                )}
              </div>
            }
          >
            {phone ? (
              <TimetableDayList
                days={SCHOOL_DAYS}
                day={phoneDay}
                onDayChange={setPhoneDay}
                slots={[...data.schedule.slots].sort((a, b) => a.order - b.order).filter((s) => s.type !== "class" || data.slotsByDay[phoneDay]?.some((x) => x.id === s.id))}
                lessonAt={(d, slotId) => byCell.get(`${d}|${slotId}`) ?? null}
                today={today}
                currentSlotId={now?.slotId ?? null}
                editable={editing}
                onLessonClick={onLessonClick}
                onEmptyClick={(slotId, anchor) => onEmptyClick({ rowId: String(phoneDay), slotId }, anchor)}
              />
            ) : (
              <TimetableGrid
                caption={`${data.section.short} weekly timetable`}
                columns={columns}
                rows={rows}
                lessonAt={lessonAt}
                isOpen={isOpen}
                editable={editing}
                dimmed={dimmed}
                now={now}
                onLessonClick={onLessonClick}
                onEmptyClick={onEmptyClick}
              />
            )}
            <Legend data={data} />
          </Card>
        </StaggerItem>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-grid lg:grid-cols-2 2xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <StaggerItem>
            <Card className="h-full" title="Subjects" subtitle={editing ? "Drag onto a free period, or pick one and click periods to place it" : "Periods placed this week"}>
              <SubjectPalette items={data.subjectCounts} editable={editing} selectedId={brush} onSelect={setBrush} className="sm:grid-cols-2" />
            </Card>
          </StaggerItem>
          <StaggerItem>
            <Card className="h-full" title="Weekly Balance" subtitle="Periods per day, by subject">
              <PillBarChart title={`${data.section.short}: periods per day by subject`} data={balance} height={150} formatValue={(v) => `${v}`} />
            </Card>
          </StaggerItem>
          {editing && (
            <StaggerItem className="lg:col-span-2 2xl:col-span-1">
              <Card className="h-full" title="Changes" subtitle={data.changes.length ? `${data.changes.length} not published yet` : "Everything is published"}>
                {data.changes.length ? (
                  <>
                    <ChangeList changes={data.changes} busy={undo.isPending || discard.isPending} onUndo={(changeId) => undo.mutate({ sectionId, changeId })} onDiscardAll={() => setConfirmDiscard(true)} />
                    <Button permission="timetable.approve" className="mt-3 w-full" shape="pill" onClick={() => setPublishOpen(true)}>
                      <Send aria-hidden />
                      Publish to teachers, students & parents
                    </Button>
                  </>
                ) : (
                  <EmptyState compact icon={CheckCircle2} title="No unpublished changes" description="Edits you make here wait in a draft until you publish them." />
                )}
              </Card>
            </StaggerItem>
          )}
        </div>
      </Stagger>

      {/* Overlays */}
      {canEdit && <BellScheduleEditor open={bellOpen} onOpenChange={setBellOpen} scheduleId={data.schedule.id} />}
      <LessonPopover lesson={popover?.lesson ?? null} anchor={popover?.anchor ?? null} when={popover ? when(popover.lesson) : undefined} actions={popover ? lessonActions(popover.lesson) : []} onClose={() => setPopover(null)} />
      <AnchoredMenu anchor={addMenu?.anchor ?? null} open={Boolean(addMenu)} onClose={() => setAddMenu(null)}>
        <DropdownMenuLabel className="text-xs font-medium text-fg-muted">
          Add to {addMenu ? `${DAY_LONG[Number(addMenu.target.rowId) as SchoolDay]} ${slotShort(classSlots.find((s) => s.id === addMenu.target.slotId) ?? classSlots[0], classSlots)}` : ""}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <MenuActions
          actions={[...data.subjectCounts]
            .sort((a, b) => b.required - b.placed - (a.required - a.placed))
            .map((s) => ({
              id: s.subject.id,
              label: `${s.subject.name} (${s.placed}/${s.required})`,
              icon: s.placed >= s.required ? CheckCircle2 : BookOpen,
              onSelect: () => {
                const t = addMenu?.target;
                if (t) void run(add.mutateAsync({ sectionId, subjectId: s.subject.id, day: Number(t.rowId) as SchoolDay, slotId: t.slotId }));
              },
            }))}
        />
      </AnchoredMenu>

      <LessonEditDialog
        lesson={editing_}
        when={editing_ ? when(editing_) : undefined}
        reference={reference.data}
        subjectIds={data.subjectCounts.map((s) => s.subject.id)}
        saving={edit.isPending}
        onClose={() => setEditing(null)}
        onSave={(patch) => {
          if (!editing_) return;
          edit.mutate({ id: editing_.id, patch }, { onSuccess: () => setEditing(null), onError: (e) => toast.error(errorText(e)) });
        }}
      />

      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(o) => !o && setRemoving(null)}
        variant="danger"
        title="Remove this lesson?"
        description={removing ? `${removing.subject.name} on ${when(removing)} leaves the draft. You can undo it.` : undefined}
        confirmLabel="Remove"
        loading={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing.id, { onSettled: () => setRemoving(null), onError: (e) => toast.error(errorText(e)) })}
      />
      <ConfirmDialog
        open={confirmDiscard}
        onOpenChange={setConfirmDiscard}
        variant="danger"
        title={`Discard ${data.section.short}'s changes?`}
        description="The class goes back to the published timetable. This can't be undone."
        confirmLabel="Discard"
        loading={discard.isPending}
        onConfirm={() => discard.mutate(sectionId, { onSettled: () => setConfirmDiscard(false), onSuccess: () => toast.success("Changes discarded.") })}
      />

      <PublishDialog
        open={publishOpen}
        onOpenChange={setPublishOpen}
        section={{ id: sectionId, label: data.section.short }}
        changes={{ thisClass: data.changes.length, all: timetableService.draftChangeCount() }}
        classesWithChanges={timetableService.draftClassCount()}
        defaults={rules.data?.publishing ?? DEFAULT_TIMETABLE_RULES.publishing}
        onPublish={async (req) => {
          const v = await publish.mutateAsync(req).catch((e: unknown) => {
            toast.error(errorText(e));
            throw e;
          });
          return v;
        }}
      />

      <VersionHistoryDrawer
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        versions={versionsList}
        loading={versions.isPending}
        restoring={restoring}
        onRestore={(v) => {
          setRestoring(v.id);
          restore.mutate(v.id, {
            onSuccess: () => {
              toast.success(`v${v.number} restored as a draft.`, { description: "Review it, then publish." });
              setHistoryOpen(false);
            },
            onError: (e) => toast.error(errorText(e)),
            onSettled: () => setRestoring(null),
          });
        }}
      />

      {printing && (
        <TimetablePrintSheet
          title={`${data.section.className} ${data.section.section}`}
          subtitle={`${data.schedule.name}${data.classTeacher ? ` · Class teacher ${data.classTeacher.name}` : ""}`}
          stats={[
            { label: "Periods / week", value: data.lessons.length },
            { label: "Subjects", value: data.subjectCounts.length },
            { label: "Teachers", value: new Set(data.lessons.map((l) => l.teacher?.id).filter(Boolean)).size },
          ]}
          slots={data.schedule.slots}
          rows={SCHOOL_DAYS.map((d) => {
            const cells: Record<string, PrintCell> = {};
            for (const s of classSlots) if (isOpen(String(d), s.id)) cells[s.id] = { kind: "free" };
            for (const l of data.lessons.filter((x) => x.day === d)) cells[l.slotId] = { kind: "lesson", title: l.subject.name, detail: shortTeacher(l.teacher?.name), meta: l.room?.name, colorIndex: l.subject.colorIndex };
            return { label: DAY_LONG[d], cells };
          })}
          subjects={data.subjectCounts.map((c) => c.subject)}
          note={`Timetable v${data.version.number}${data.isDraft ? " (draft)" : ""}`}
        />
      )}
    </div>
  );
}

function ClassPicker({ current }: { current: string }) {
  const navigate = useNavigate();
  const ref = useTimetableReference();
  return (
    <PremiumSelect
      aria-label="Class"
      size="pill"
      className="w-40"
      value={current}
      onChange={(v) => navigate(`/timetable/class/${v}`)}
      options={(ref.data?.sections ?? []).map((s) => ({ value: `${s.classId}/${s.id}`, label: s.short }))}
    />
  );
}

function Legend({ data }: { data: ClassTimetable }) {
  return (
    <ul className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border pt-3 text-xs text-fg-muted" aria-label="Legend">
      {data.subjectCounts.map((s) => (
        <li key={s.subject.id} className="flex items-center gap-1.5">
          <SubjectDot colorIndex={s.subject.colorIndex} />
          {s.subject.name}
        </li>
      ))}
      <li className="flex items-center gap-1.5">
        <span aria-hidden className="h-3 w-4 rounded-sm border border-dashed border-fg-muted" />
        Substitute today
      </li>
      <li className="flex items-center gap-1.5">
        <Lock className="h-3 w-3" aria-hidden />
        Locked
      </li>
      <li className="flex items-center gap-1.5">
        <AlertTriangle className="h-3 w-3 text-danger" aria-hidden />
        Conflict
      </li>
      <li className="flex items-center gap-1.5">
        <span aria-hidden className="h-3 w-4 rounded-sm bg-hatch" />
        Break / no class
      </li>
    </ul>
  );
}
