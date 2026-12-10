import { useEffect, useMemo, useRef, useState } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  pointerWithin,
  rectIntersection,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  BarChart3,
  BookOpen,
  Calculator,
  Maximize2,
  Minimize2,
  CheckCircle2,
  Dumbbell,
  FlaskConical,
  Globe2,
  Languages,
  Lightbulb,
  Monitor,
  RotateCcw,
  Save,
  Sparkles,
  Table2,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";

import { AIInsightCard } from "@/components/ai/AIInsightCard";
import { HorizontalBarChart } from "@/components/charts/HorizontalBarChart";
import { PageHeader } from "@/components/layout/PageHeader";
import { AssignmentMatrix, type CellDropData, type MatrixCell } from "@/components/ui/AssignmentMatrix";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DraggablePersonList, type ListPerson, type PersonDragData } from "@/components/ui/DraggablePersonList";
import { ErrorState } from "@/components/ui/EmptyState";
import { KpiCard } from "@/components/ui/KpiCard";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { useAssignments, useSaveAssignments } from "@/hooks/teachers/useTeachers";
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard";
import { useUrlState } from "@/hooks/useUrlState";
import { formatCount } from "@/lib/format";
import { departmentName } from "@/lib/teachers";
import { useBreakpoint } from "@/hooks/useMediaQuery";
import { cn } from "@/lib/utils";
import { workloadTone } from "@/lib/workload";
import {
  applyBalance,
  autoAssign,
  autoBalanceWorkload,
  canTake,
  conflictReasons,
  detectConflicts,
  workloads,
} from "@/services/automationService";
import type { AssignmentBoard, ClassAssignment } from "@/types/teacher";

const SUBJECT_ICON: Record<string, LucideIcon> = {
  math: Calculator,
  science: FlaskConical,
  english: BookOpen,
  nepali: Languages,
  social: Globe2,
  computer: Monitor,
  hpe: Dumbbell,
};

const RANGES = [
  { value: "upper", label: "Classes 6–10", test: (order: number) => order >= 6 },
  { value: "lower", label: "Classes 1–5", test: (order: number) => order <= 5 },
  { value: "all", label: "All classes", test: () => true },
];

/** Drop on the cell under the pointer; keyboard dragging has no pointer, so fall back to overlap. */
const collision: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  return hits.length ? hits : rectIntersection(args);
};

const sameCells = (a: ClassAssignment[], b: ClassAssignment[]) => a.length === b.length && a.every((c, i) => c.id === b[i].id && c.teacherId === b[i].teacherId);

/** Teachers › Class & Subject Assignment (design image 6). */
export function TeacherAssignmentsPage() {
  const board = useAssignments();
  if (board.isPending) return <PageSkeleton variant="detail" />;
  if (board.isError || !board.data) return <Card className="p-card"><ErrorState onRetry={() => void board.refetch()} /></Card>;
  return <AssignmentsEditor board={board.data} />;
}

function AssignmentsEditor({ board }: { board: AssignmentBoard }) {
  const [url, setUrl] = useUrlState({ range: "upper", suggestions: "", teacher: "", class: "" });
  const highlightIds = useMemo(() => (url.teacher ? url.teacher.split(",") : []), [url.teacher]);
  const [baseline, setBaseline] = useState(board.cells);
  const [cells, setCells] = useState(board.cells);
  const [fill, setFill] = useState<Record<string, number>>({});
  const [picker, setPicker] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  // From xl the teacher list is a narrow side panel: workload bars go under the names.
  const sidePanel = useBreakpoint("xl") || expanded;
  // Esc leaves full screen (unless a dialog is open: it closes first).
  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector("[role='dialog']") && setExpanded(false);
    // Capture phase: decided before the dialog handles the same key and closes.
    window.addEventListener("keydown", onKey, true);
    // The page behind stays put while full screen is open.
    const main = document.querySelector("main");
    const overflow = main?.style.overflow ?? "";
    if (main) main.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey, true);
      if (main) main.style.overflow = overflow;
    };
  }, [expanded]);
  const [dragging, setDragging] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"save" | "reset" | null>(null);
  const [announce, setAnnounce] = useState("");
  const timers = useRef<number[]>([]);
  const suggestionsRef = useRef<HTMLDivElement>(null);
  const [flash, setFlash] = useState(false);
  const save = useSaveAssignments();

  const dirty = !sameCells(cells, baseline);
  const { blocker, allowNextNavigation } = useUnsavedChangesGuard(dirty);

  // A refetch after saving (or a change elsewhere) refreshes the board when nothing is pending here.
  useEffect(() => {
    if (!dirty) {
      setBaseline(board.cells);
      setCells(board.cells);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the server data changes
  }, [board.cells]);

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  // ?suggestions=open (from the hub's "Auto-balance"): bring the suggestions into view.
  useEffect(() => {
    if (url.suggestions !== "open") return;
    const t = window.setTimeout(() => {
      suggestionsRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      setFlash(true);
      timers.current.push(window.setTimeout(() => setFlash(false), 2400));
    }, 600);
    return () => window.clearTimeout(t);
  }, [url.suggestions]);

  const teachers = board.teachers;
  const teacherById = useMemo(() => new Map(teachers.map((t) => [t.id, t])), [teachers]);
  const subjectById = useMemo(() => new Map(board.subjects.map((s) => [s.id, s])), [board.subjects]);
  const sectionById = useMemo(() => new Map(board.sections.map((s) => [s.id, s])), [board.sections]);
  const loads = useMemo(() => workloads(cells, teachers), [cells, teachers]);
  const conflicts = useMemo(() => detectConflicts(cells), [cells]);
  const reasons = useMemo(() => conflictReasons(conflicts), [conflicts]);
  const suggestions = useMemo(() => autoBalanceWorkload(cells, teachers, board.sections, board.subjects), [cells, teachers, board.sections, board.subjects]);

  const total = cells.reduce((n, c) => n + c.periodsPerWeek, 0);
  const assigned = cells.filter((c) => c.teacherId).reduce((n, c) => n + c.periodsPerWeek, 0);
  const overloaded = teachers.filter((t) => (loads.get(t.id)?.used ?? 0) > t.maxPeriods);
  const changes = cells.filter((c, i) => c.teacherId !== baseline[i]?.teacherId).length;

  const range = RANGES.find((r) => r.value === (url.teacher || url.class ? "all" : url.range)) ?? RANGES[0];
  // ?class= (from Academics) narrows the board to one class.
  const only = url.class ? board.sections.filter((s) => s.id.startsWith(`${url.class}-`)) : [];
  const rows = (only.length ? only : board.sections.filter((s) => range.test(s.classOrder))).map((s) => ({ id: s.id, label: s.label }));
  const columns = board.subjects.map((s) => ({ id: s.id, label: s.name, icon: SUBJECT_ICON[s.id] }));

  const matrix: Record<string, MatrixCell> = {};
  for (const c of cells) {
    const t = c.teacherId ? teacherById.get(c.teacherId) : undefined;
    matrix[c.id] = {
      person: t ? { id: t.id, name: t.name, photoUrl: t.photoUrl } : null,
      conflict: reasons.get(c.id),
      highlight: Boolean(t && highlightIds.includes(t.id)),
      fillIndex: fill[c.id],
    };
  }

  const describe = (c: ClassAssignment) => `${sectionById.get(c.sectionId)?.label ?? c.sectionId} ${subjectById.get(c.subjectId)?.name ?? ""}`;

  const assign = (cellId: string, teacherId: string | null) => {
    const cell = cells.find((c) => c.id === cellId);
    if (!cell) return;
    const teacher = teacherId ? teacherById.get(teacherId) : undefined;
    const subject = subjectById.get(cell.subjectId);
    if (teacher && subject && teacher.department !== subject.department) {
      toast.error(`${teacher.name} teaches ${departmentName(teacher.department)}.`, { description: `Drop them on a ${departmentName(teacher.department, { short: true })} column.` });
      return;
    }
    const next = cells.map((c) => (c.id === cellId ? { ...c, teacherId } : c));
    setCells(next);
    setFill((f) => {
      const rest = { ...f };
      delete rest[cellId];
      return rest;
    });
    const text = teacher ? `${teacher.name} assigned to ${describe(cell)}.` : `${describe(cell)} is now unassigned.`;
    setAnnounce(text);
    if (teacher && !canTake(cells, cell, teacher.id)) toast.warning(`${teacher.name} now has a clash.`, { description: conflictReasons(detectConflicts(next)).get(cellId) });
  };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor),
  );
  const onDragStart = (e: DragStartEvent) => setDragging((e.active.data.current as PersonDragData | undefined)?.personId ?? null);
  const onDragEnd = (e: DragEndEvent) => {
    setDragging(null);
    const person = (e.active.data.current as PersonDragData | undefined)?.personId;
    const target = (e.over?.data.current as CellDropData | undefined)?.cellKey;
    if (person && target) assign(target, person);
  };

  const runAutoAssign = () => {
    const empty = cells.filter((c) => !c.teacherId).length;
    if (!empty) {
      toast.info("Every slot already has a teacher.");
      return;
    }
    const result = autoAssign(cells, teachers, board.subjects);
    setCells(result.cells);
    setFill(Object.fromEntries(result.filled.map((id, i) => [id, i])));
    if (result.filled.length && url.range !== "all") setUrl({ range: "all" });
    const left = empty - result.filled.length;
    toast.success(`Auto-assigned ${result.filled.length} of ${empty} empty slots.`, {
      description: left ? `${left} still need a teacher: nobody in that department is free without going over 30 periods.` : "Review the changes, then save.",
    });
    setAnnounce(`Auto-assign filled ${result.filled.length} slots.`);
  };

  const applySuggestions = (ids: string[]) => {
    const chosen = suggestions.filter((s) => ids.includes(s.id));
    setCells((cur) => applyBalance(cur, chosen));
    setAnnounce(`${chosen.length} workload ${chosen.length === 1 ? "change" : "changes"} applied.`);
  };

  const pickerCell = picker ? cells.find((c) => c.id === picker) : undefined;
  const pickerPeople: ListPerson[] = pickerCell
    ? teachers
        .filter((t) => t.department === subjectById.get(pickerCell.subjectId)?.department)
        .map((t) => {
          const w = loads.get(t.id) ?? { used: 0, limit: t.maxPeriods };
          const clash = t.id !== pickerCell.teacherId && !canTake(cells, pickerCell, t.id);
          return { id: t.id, name: t.name, photoUrl: t.photoUrl, subtitle: t.subjectLabel, used: w.used, limit: w.limit, disabledReason: clash ? "Busy in one of these periods" : undefined };
        })
        .sort((a, b) => Number(Boolean(a.disabledReason)) - Number(Boolean(b.disabledReason)) || a.used - b.used)
    : [];

  const listPeople: ListPerson[] = teachers
    .map((t) => {
      const w = loads.get(t.id) ?? { used: 0, limit: t.maxPeriods };
      return { id: t.id, name: t.name, photoUrl: t.photoUrl, subtitle: t.subjectLabel, used: w.used, limit: w.limit };
    })
    .sort((a, b) => Number(highlightIds.includes(b.id)) - Number(highlightIds.includes(a.id)) || b.used - b.limit - (a.used - a.limit) || a.name.localeCompare(b.name));

  const avg = Math.round(teachers.reduce((n, t) => n + (loads.get(t.id)?.used ?? 0), 0) / Math.max(1, teachers.length));
  const distribution = [...teachers]
    .map((t) => ({ t, used: loads.get(t.id)?.used ?? 0 }))
    .sort((a, b) => Number(highlightIds.includes(b.t.id)) - Number(highlightIds.includes(a.t.id)) || b.used - a.used)
    .slice(0, 8)
    .map(({ t, used }) => {
      const tone = workloadTone(used, t.maxPeriods);
      return { id: t.id, label: t.name, value: used, tone: tone === "success" ? ("brand" as const) : tone };
    });

  // Pairs the curriculum doesn't have get a dash instead of an empty slot.
  for (const r of rows) for (const c of columns) matrix[`${r.id}:${c.id}`] ??= { person: null, notTaught: true };

  const draggingTeacher = dragging ? teacherById.get(dragging) : undefined;

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        breadcrumbs={[{ label: "Teachers", to: "/teachers" }, { label: "Assignments" }]}
        title="Class & Subject Assignment"
        description="Assign teachers to classes and keep workloads balanced."
        actions={
          <>
            <Button permission="teachers.edit" variant="outline-primary" size="lg" shape="pill" disabled={!dirty} onClick={() => setConfirm("reset")}>
              <RotateCcw aria-hidden />
              Reset
            </Button>
            <Button permission="teachers.edit" variant="ai" size="lg" shape="pill" onClick={runAutoAssign}>
              <Sparkles aria-hidden />
              Auto-assign
            </Button>
            <Button permission="teachers.edit" size="lg" shape="pill" disabled={!dirty} loading={save.isPending} onClick={() => setConfirm("save")}>
              <Save aria-hidden />
              Save Assignments
            </Button>
          </>
        }
      />

      <p className="sr-only" aria-live="polite">
        {announce}
      </p>

      <Stagger className="space-y-grid">
        <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
          <StaggerItem>
            <KpiCard
              highlighted label="Total Periods" value={total} format={formatCount}
              footer={<span className="text-body text-primary-foreground/80">Periods to teach each week</span>}
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              label="Assigned" value={assigned} format={formatCount}
              footer={<span className="text-body text-fg-muted">{Math.round((assigned / Math.max(1, total)) * 100)}% of periods covered</span>}
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              label="Unassigned" value={total - assigned} format={formatCount}
              footer={<span className={cn("text-body", total - assigned > 0 ? "text-warning" : "text-fg-muted")}>{total - assigned > 0 ? "Periods without a teacher" : "Every period has a teacher"}</span>}
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              label="Overloaded Teachers" value={overloaded.length} format={formatCount}
              footer={
                <span className={cn("text-body", conflicts.length || overloaded.length ? "text-danger" : "text-fg-muted")}>
                  {conflicts.length ? `${conflicts.length} timetable ${conflicts.length === 1 ? "clash" : "clashes"}` : "Above 30 periods a week"}
                </span>
              }
            />
          </StaggerItem>
        </div>

        <DndContext sensors={sensors} collisionDetection={collision} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setDragging(null)}>
          {/* Full screen: the matrix and the teacher list fill the window (still one drag-and-drop area). */}
          <div
            className={cn(
              "grid gap-grid",
              expanded
                ? "fixed inset-0 z-40 !mt-0 animate-[appear_200ms_ease-out] grid-cols-1 overflow-y-auto bg-shell p-4 md:p-6 lg:grid-cols-[minmax(0,1fr)_18rem] lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden"
                : "xl:grid-cols-[minmax(0,1fr)_19rem] 2xl:grid-cols-[minmax(0,1fr)_21rem]",
            )}
          >
            <StaggerItem className="min-h-0">
              <Card
                title="Assignment Matrix"
                icon={Table2}
                className="h-full"
                bodyClassName="flex flex-col"
                actions={
                  <div className="flex flex-wrap items-center gap-3">
                    <ul className="hidden items-center gap-3 text-xs text-fg-muted lg:flex">
                      <li className="flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-pill bg-primary" />Assigned</li>
                      <li className="flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-pill bg-danger" />Conflict</li>
                      <li className="flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-pill border border-dashed border-fg-muted" />Empty</li>
                    </ul>
                    {only.length > 0 && (
                      <Button variant="ghost" size="sm" onClick={() => setUrl({ class: "", range: "all" })}>
                        Showing {only[0].label.replace(/[A-Z]$/, "")} · Show all
                      </Button>
                    )}
                    <PremiumSelect
                      size="pill"
                      tone="soft"
                      value={range.value}
                      onChange={(v) => setUrl({ range: v, teacher: "", class: "" })}
                      options={RANGES.map((r) => ({ value: r.value, label: r.label }))}
                      aria-label="Classes to show"
                    />
                    <IconButton
                      icon={expanded ? Minimize2 : Maximize2}
                      label={expanded ? "Exit full screen" : "Full screen"}
                      variant="soft"
                      onClick={() => setExpanded((v) => !v)}
                    />
                  </div>
                }
              >
                <AssignmentMatrix rows={rows} columns={columns} cells={matrix} onCellClick={setPicker} className={expanded ? "min-h-0" : "max-h-[38rem]"} minCellWidth={expanded ? "6.75rem" : undefined} />
                <p className="mt-3 shrink-0 text-xs text-fg-muted">Drag a teacher onto a cell, or click a cell to choose one. Clashes are outlined in red.</p>
              </Card>
            </StaggerItem>
            <StaggerItem className="min-h-0">
              <Card title="Teachers" icon={UsersRound} className="h-full">
                <DraggablePersonList people={listPeople} highlightIds={highlightIds} stacked={sidePanel} className={expanded ? "h-full" : undefined} listClassName={expanded ? "max-h-none flex-1" : undefined} />
              </Card>
            </StaggerItem>
          </div>

          <DragOverlay dropAnimation={null}>
            {draggingTeacher && (
              <div className="flex w-64 rotate-2 items-center gap-3 rounded-tile border border-border bg-surface px-3 py-2.5 shadow-pop">
                <PersonAvatar name={draggingTeacher.name} src={draggingTeacher.photoUrl} size="md" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-fg">{draggingTeacher.name}</span>
                  <span className="block text-xs text-fg-muted">{departmentName(draggingTeacher.department)}</span>
                </span>
              </div>
            )}
          </DragOverlay>
        </DndContext>

        <div className="grid gap-grid xl:grid-cols-2">
          <StaggerItem>
            <div ref={suggestionsRef} className={cn("h-full rounded-card transition-shadow duration-slow", flash && "ring-4 ring-ai/40")}>
              <AIInsightCard
                title="Auto-balance Suggestions"
                emptyText={overloaded.length ? "No safe moves left: every colleague with room has a clash." : "Workloads are balanced. Nothing to move."}
                headerAction={
                  suggestions.length > 1 ? (
                    <Button
                      variant="ai"
                      size="xs"
                      shape="pill"
                      onClick={() => {
                        applySuggestions(suggestions.map((s) => s.id));
                        toast.success(`${suggestions.length} workload changes applied. Save to keep them.`);
                      }}
                    >
                      <CheckCircle2 aria-hidden />
                      Apply all
                    </Button>
                  ) : undefined
                }
                items={suggestions.map((s) => ({
                  id: s.id,
                  icon: Lightbulb,
                  text: s.text,
                  actionLabel: "Apply",
                  doneLabel: "Applied",
                  onAction: async () => {
                    await new Promise((r) => window.setTimeout(r, 300));
                    timers.current.push(window.setTimeout(() => applySuggestions([s.id]), 700));
                  },
                }))}
              />
            </div>
          </StaggerItem>
          <StaggerItem>
            <Card title="Workload Distribution" icon={BarChart3} className="h-full" subtitle={`Top ${distribution.length} by periods per week`}>
              <HorizontalBarChart title="Teacher workload, periods per week" data={distribution} reference={{ value: avg, label: `Avg: ${avg}` }} />
            </Card>
          </StaggerItem>
        </div>
      </Stagger>

      <Dialog open={Boolean(picker)} onOpenChange={(o) => !o && setPicker(null)}>
        <DialogContent className="max-w-md rounded-card border-border bg-surface">
          <DialogHeader>
            <DialogTitle>{pickerCell ? describe(pickerCell) : "Assign"}</DialogTitle>
            <DialogDescription>
              {pickerCell ? `${pickerCell.periodsPerWeek} periods a week. Teachers with a clash are greyed out.` : ""}
            </DialogDescription>
          </DialogHeader>
          <DraggablePersonList
            mode="pick"
            people={pickerPeople}
            searchLabel="Search teachers for this class"
            listClassName="max-h-80"
            onPick={(id) => {
              if (picker) assign(picker, id);
              setPicker(null);
            }}
          />
          {pickerCell?.teacherId && (
            <Button
              variant="outline"
              shape="pill"
              className="border-danger/50 text-danger hover:bg-danger-soft"
              onClick={() => {
                assign(pickerCell.id, null);
                setPicker(null);
              }}
            >
              Unassign
            </Button>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirm === "save"}
        onOpenChange={(o) => !o && setConfirm(null)}
        icon={Save}
        title="Save assignments?"
        description={`${changes} ${changes === 1 ? "class changes" : "classes change"} teacher.${conflicts.length ? ` ${conflicts.length} timetable ${conflicts.length === 1 ? "clash remains" : "clashes remain"}.` : ""} Teachers are notified of their new classes.`}
        confirmLabel="Save"
        loading={save.isPending}
        onConfirm={() =>
          save.mutate(cells, {
            onSuccess: (r) => {
              setBaseline(cells);
              setFill({});
              toast.success("Assignments saved.", { description: `${r.changed} teachers' workloads updated.` });
            },
            onError: () => toast.error("Couldn't save. Please try again."),
            onSettled: () => setConfirm(null),
          })
        }
      />
      <ConfirmDialog
        open={confirm === "reset"}
        onOpenChange={(o) => !o && setConfirm(null)}
        variant="danger"
        icon={RotateCcw}
        title="Discard your changes?"
        description={`${changes} unsaved ${changes === 1 ? "change" : "changes"} will be undone.`}
        confirmLabel="Reset"
        onConfirm={() => {
          setCells(baseline);
          setFill({});
          setConfirm(null);
          toast.info("Changes discarded.");
        }}
      />
      <ConfirmDialog
        open={blocker.state === "blocked"}
        onOpenChange={(o) => !o && blocker.state === "blocked" && blocker.reset()}
        variant="danger"
        title="Leave without saving?"
        description="Your assignment changes will be lost."
        confirmLabel="Leave"
        cancelLabel="Stay"
        onConfirm={() => {
          allowNextNavigation();
          if (blocker.state === "blocked") blocker.proceed();
        }}
      />
    </div>
  );
}
