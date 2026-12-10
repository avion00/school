/** Add / edit and bulk actions for classes and sections, each with a preview where students move. */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ArrowRightLeft,
  BookOpen,
  DoorOpen,
  Gauge,
  ListChecks,
  ListOrdered,
  NotebookText,
  Scale,
  ShieldCheck,
  Trash2,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Link } from "react-router-dom";

import {
  ActionDialog,
  CapacityBar,
  PreviewList,
} from "@/components/academics/shared";
import { report } from "@/components/academics/state";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { Drawer } from "@/components/ui/drawer";
import { EmptyState } from "@/components/ui/EmptyState";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { NumberStepper } from "@/components/ui/NumberStepper";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { Switch } from "@/components/ui/switch";
import {
  useAcademicIssues,
  useAcademicsWrite,
  useAcademicTeachers,
  useArchivePreview,
  useBalancePreview,
  useMovePreview,
  useRenumberPreview,
  useRooms,
  useSections,
} from "@/hooks/academics";
import { useFormat } from "@/hooks/useFormat";
import {
  classNameFor,
  levelGroupLabel,
  levelGroupOf,
} from "@/lib/academics/levels";
import type { RollOrder } from "@/lib/academics/roll";
import { cn } from "@/lib/utils";
import {
  academicsService,
  type ClassView,
  type SectionInput,
} from "@/services/academicsService";
import type { SectionView } from "@/services/academicsFacts";
import type { IssueGroup, ShiftId } from "@/types/academics";

const SHIFTS: { value: ShiftId; label: string }[] = [
  { value: "morning", label: "Morning" },
  { value: "day", label: "Day" },
];

/* ── Form pieces shared by the drawers ───────────────────────────────── */

function FormBlock({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-4">
      <header>
        <h3 className="text-sm font-semibold text-fg">{title}</h3>
        {hint && <p className="text-xs text-fg-muted">{hint}</p>}
      </header>
      {children}
    </section>
  );
}

function ToggleRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-fg">{label}</p>
        {hint && <p className="text-xs text-fg-muted">{hint}</p>}
      </div>
      <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
    </div>
  );
}

function DrawerFooter({
  onCancel,
  onSave,
  saving,
  label,
  disabled,
}: {
  onCancel: () => void;
  onSave: () => void;
  saving: boolean;
  label: string;
  disabled?: boolean;
}) {
  return (
    <div className="flex justify-end gap-2">
      <Button variant="outline" shape="pill" onClick={onCancel}>
        Cancel
      </Button>
      <Button shape="pill" onClick={onSave} disabled={saving || disabled}>
        {saving ? "Saving…" : label}
      </Button>
    </div>
  );
}

/* ── Class ────────────────────────────────────────────────────────────── */

const LEVELS = Array.from({ length: 15 }, (_, i) => i - 2);

export function ClassDrawer({
  open,
  onClose,
  cls,
  taken,
}: {
  open: boolean;
  onClose: () => void;
  cls?: ClassView | null;
  taken: number[];
}) {
  const free = LEVELS.filter((l) => !taken.includes(l));
  const blank = () => ({
    level: cls?.level ?? free[0] ?? 1,
    hasStreams: cls?.hasStreams ?? false,
    dailyOps: cls?.dailyOps ?? true,
    streams: cls ? "" : "Science, Management",
    sections: "A, B",
    capacity: 40,
    shift: "day" as ShiftId,
  });
  const [form, setForm] = useState(blank);
  useEffect(() => {
    if (open) setForm(blank());
    // Only a fresh opening resets the form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, cls?.id]);
  const save = useAcademicsWrite(academicsService.saveClass);
  const set = (patch: Partial<typeof form>) =>
    setForm((f) => ({ ...f, ...patch }));
  const split = (text: string) =>
    text
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  const sections = split(form.sections);

  const submit = async () => {
    const done = await report(
      save.mutateAsync({
        id: cls?.id,
        level: form.level,
        hasStreams: form.hasStreams,
        dailyOps: form.dailyOps,
        levelGroup: levelGroupOf(form.level),
        streams: form.hasStreams ? split(form.streams) : [],
        sections: cls ? [] : sections,
        capacity: form.capacity,
        shift: form.shift,
      }),
      `${classNameFor(form.level)} saved`,
    );
    if (done) onClose();
  };

  return (
    <Drawer
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title={cls ? `Edit ${cls.name}` : "Add a class"}
      description={
        cls
          ? "Change how this class runs. Sections are edited one by one."
          : "Create the class and its first sections in one go."
      }
      widthClassName="sm:max-w-lg"
      footer={
        <DrawerFooter
          onCancel={onClose}
          onSave={() => void submit()}
          saving={save.isPending}
          label={cls ? "Save changes" : "Create class"}
          disabled={!cls && !free.length}
        />
      }
    >
      <div className="space-y-6 p-5">
        <FormBlock title="Class">
          <FormField
            label="Class"
            required
            hint={`Level group: ${levelGroupLabel(levelGroupOf(form.level))}`}
          >
            <PremiumSelect
              value={String(form.level)}
              onChange={(v) => set({ level: Number(v) })}
              disabled={!!cls}
              options={(cls ? [cls.level] : free).map((l) => ({
                value: String(l),
                label: classNameFor(l),
              }))}
            />
          </FormField>
          <div className="divide-y divide-border/60 rounded-tile border border-border">
            <ToggleRow
              label="Daily attendance, timetable and exams"
              hint="Turn off for classes that only need enrolment."
              checked={form.dailyOps}
              onChange={(v) => set({ dailyOps: v })}
            />
            <ToggleRow
              label="Has streams"
              hint="Science, Management… for Classes 11–12."
              checked={form.hasStreams}
              onChange={(v) => set({ hasStreams: v })}
            />
          </div>
          {form.hasStreams && (
            <FormField
              label={cls ? "Add streams" : "Streams"}
              hint={
                cls?.streams.length
                  ? `Now: ${cls.streams.map((s) => s.name).join(", ")}`
                  : "Separate with commas."
              }
            >
              <Input
                value={form.streams}
                onChange={(e) => set({ streams: e.target.value })}
              />
            </FormField>
          )}
        </FormBlock>
        {!cls && (
          <FormBlock
            title="First sections"
            hint="You can add more sections later."
          >
            <FormField
              label="Sections to create"
              hint="Separate with commas: A, B, C."
            >
              <Input
                value={form.sections}
                onChange={(e) => set({ sections: e.target.value })}
              />
            </FormField>
            {sections.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {sections.map((name) => (
                  <StatusChip key={name} tone="brand">
                    {classNameFor(form.level)} · {name}
                  </StatusChip>
                ))}
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Seats per section">
                <NumberStepper
                  value={form.capacity}
                  onChange={(v) => set({ capacity: v })}
                  min={1}
                  max={120}
                  label="Seats per section"
                />
              </FormField>
              <FormField label="Shift">
                <SegmentedControl
                  options={SHIFTS}
                  value={form.shift}
                  onChange={(v) => set({ shift: v })}
                  ariaLabel="Shift"
                  semantics="radio"
                />
              </FormField>
            </div>
          </FormBlock>
        )}
      </div>
    </Drawer>
  );
}

/* ── Section ──────────────────────────────────────────────────────────── */

const nextName = (sections: SectionView[]) => {
  const used = new Set(sections.map((s) => s.name.toUpperCase()));
  for (let code = 65; code <= 90; code++)
    if (!used.has(String.fromCharCode(code))) return String.fromCharCode(code);
  return "";
};

export function SectionDrawer({
  open,
  onClose,
  cls,
  section,
}: {
  open: boolean;
  onClose: () => void;
  cls: ClassView | null;
  section?: SectionView | null;
}) {
  const rooms = useRooms();
  const teachers = useAcademicTeachers();
  const all = useSections();
  const blank = (): SectionInput => {
    const siblings = cls?.sections ?? [];
    return {
      id: section?.id,
      classId: cls?.id ?? section?.classId ?? "",
      name: section?.name ?? nextName(siblings),
      capacity: section?.capacity ?? siblings[0]?.capacity ?? 40,
      shift: section?.shift ?? siblings[0]?.shift ?? "day",
      streamId: section ? section.streamId : (cls?.streams[0]?.id ?? null),
      roomId: section?.roomId ?? null,
      classTeacherId: section?.classTeacher?.id ?? null,
    };
  };
  const [form, setForm] = useState<SectionInput>(blank);
  useEffect(() => {
    if (open) setForm(blank());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, section?.id, cls?.id]);
  const save = useAcademicsWrite(academicsService.saveSection);
  const set = (patch: Partial<SectionInput>) =>
    setForm((f) => ({ ...f, ...patch }));
  const roomUser = useMemo(
    () =>
      new Map(
        (all.data ?? [])
          .filter((s) => s.roomId && s.id !== section?.id)
          .map((s) => [`${s.roomId}|${s.shift}`, s.short]),
      ),
    [all.data, section?.id],
  );
  const teacherOf = useMemo(
    () => new Map((all.data ?? []).map((s) => [s.id, s.short])),
    [all.data],
  );
  const className = cls?.name ?? section?.className ?? "";
  const teacher = (teachers.data ?? []).find(
    (t) => t.id === form.classTeacherId,
  );
  const busyRoom = form.roomId
    ? roomUser.get(`${form.roomId}|${form.shift}`)
    : undefined;
  const takenTeacher =
    teacher?.classTeacherOf && teacher.classTeacherOf !== section?.id
      ? teacherOf.get(teacher.classTeacherOf)
      : undefined;

  const submit = async () => {
    const done = await report(
      save.mutateAsync(form),
      `Section ${form.name} saved`,
    );
    if (done) onClose();
  };

  return (
    <Drawer
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title={
        section ? `Edit ${section.title}` : `Add a section to ${className}`
      }
      description={
        section
          ? "Seats, shift, room and class teacher."
          : "Students can be moved in once it exists."
      }
      widthClassName="sm:max-w-lg"
      footer={
        <DrawerFooter
          onCancel={onClose}
          onSave={() => void submit()}
          saving={save.isPending}
          label={section ? "Save changes" : "Add section"}
          disabled={!form.name.trim()}
        />
      }
    >
      <div className="space-y-6 p-5">
        <FormBlock title="Section">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Section name"
              required
              hint="Letters or numbers, such as D."
            >
              <Input
                value={form.name}
                maxLength={8}
                onChange={(e) => set({ name: e.target.value })}
              />
            </FormField>
            <FormField label="Seats">
              <NumberStepper
                value={form.capacity}
                onChange={(v) => set({ capacity: v })}
                min={1}
                max={120}
                label="Seats"
              />
            </FormField>
          </div>
          {section && form.capacity < section.students && (
            <Callout tone="warning">
              {section.short} already has {section.students} students — more
              than {form.capacity} seats.
            </Callout>
          )}
          {cls?.hasStreams && (
            <FormField label="Stream">
              <PremiumSelect
                value={form.streamId ?? ""}
                onChange={(v) => set({ streamId: v || null })}
                options={cls.streams.map((s) => ({
                  value: s.id,
                  label: s.name,
                }))}
              />
            </FormField>
          )}
          <FormField label="Shift">
            <SegmentedControl
              options={SHIFTS}
              value={form.shift}
              onChange={(v) => set({ shift: v })}
              ariaLabel="Shift"
              semantics="radio"
            />
          </FormField>
        </FormBlock>
        <FormBlock
          title="Room and class teacher"
          hint="One room per shift; a teacher looks after one section."
        >
          <FormField
            label="Room"
            hint={
              busyRoom ? `Also used by ${busyRoom} in this shift.` : undefined
            }
          >
            <PremiumSelect
              value={form.roomId ?? ""}
              onChange={(v) => set({ roomId: v || null })}
              options={[
                { value: "", label: "No room" },
                ...(rooms.data ?? []).map((r) => ({
                  value: r.id,
                  label: roomUser.has(`${r.id}|${form.shift}`)
                    ? `${r.name} (used by ${roomUser.get(`${r.id}|${form.shift}`)})`
                    : r.name,
                })),
              ]}
            />
          </FormField>
          <FormField label="Class teacher">
            <PremiumSelect
              value={form.classTeacherId ?? ""}
              onChange={(v) => set({ classTeacherId: v || null })}
              options={[
                { value: "", label: "Not assigned" },
                ...(teachers.data ?? []).map((t) => ({
                  value: t.id,
                  label:
                    t.classTeacherOf && t.classTeacherOf !== section?.id
                      ? `${t.name} (class teacher of ${teacherOf.get(t.classTeacherOf) ?? "another section"})`
                      : t.name,
                })),
              ]}
            />
          </FormField>
          {teacher && (
            <div className="flex items-center gap-3 rounded-tile border border-border/70 bg-surface-muted/50 px-4 py-3">
              <PersonAvatar name={teacher.name} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-fg">
                  {teacher.name}
                </p>
                <p className="text-xs text-fg-muted">
                  {takenTeacher
                    ? `Moves here from ${takenTeacher}; that section will need a new class teacher.`
                    : "Class teacher of this section"}
                </p>
              </div>
              {takenTeacher && <StatusChip tone="warning">Moves</StatusChip>}
            </div>
          )}
        </FormBlock>
      </div>
    </Drawer>
  );
}

/* ── Setup check ──────────────────────────────────────────────────────── */

const GROUPS: IssueGroup[] = [
  "Teachers",
  "Curriculum",
  "Rooms",
  "Capacity",
  "Optional subjects",
  "Syllabus",
];

const GROUP_ICON: Record<IssueGroup, LucideIcon> = {
  Teachers: Users,
  Curriculum: BookOpen,
  Rooms: DoorOpen,
  Capacity: Gauge,
  "Optional subjects": ListChecks,
  Syllabus: NotebookText,
};

export function ValidationDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const format = useFormat();
  const issues = useAcademicIssues(open);
  const list = issues.data ?? [];
  const problems = list.filter((i) => i.severity === "error").length;
  const present = GROUPS.filter((g) => list.some((i) => i.group === g));
  return (
    <Drawer
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title="Setup check"
      description={
        issues.data
          ? list.length
            ? `${format.number(list.length)} ${list.length === 1 ? "item needs" : "items need"} attention`
            : "Everything is set up"
          : "Checking…"
      }
      widthClassName="sm:max-w-xl"
      footer={
        <div className="flex justify-end">
          <Button variant="outline" shape="pill" onClick={onClose}>
            Close
          </Button>
        </div>
      }
    >
      <div className="space-y-5 p-5">
        {!issues.data && (
          <div className="space-y-3">
            <Skeleton className="h-24 w-full rounded-tile" />
            <Skeleton className="h-48 w-full rounded-tile" />
          </div>
        )}
        {issues.data && !list.length && (
          <EmptyState
            icon={ShieldCheck}
            title="Everything is set up"
            description="No missing teachers, rooms or curriculum problems."
            compact
          />
        )}
        {list.length > 0 && (
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-tile border border-danger/20 bg-danger-soft/60 px-4 py-3">
              <p className="text-xs font-medium text-danger">Must fix</p>
              <p className="text-2xl font-semibold tabular text-fg">
                {format.number(problems)}
              </p>
              <p className="text-xs text-fg-muted">
                Lessons or marks are affected
              </p>
            </div>
            <div className="rounded-tile border border-warning/20 bg-warning-soft/60 px-4 py-3">
              <p className="text-xs font-medium text-warning">Should fix</p>
              <p className="text-2xl font-semibold tabular text-fg">
                {format.number(list.length - problems)}
              </p>
              <p className="text-xs text-fg-muted">
                Worth sorting before term starts
              </p>
            </div>
          </div>
        )}
        {present.map((group) => {
          const rows = list
            .filter((i) => i.group === group)
            .sort(
              (x, y) =>
                Number(y.severity === "error") - Number(x.severity === "error"),
            );
          const Icon = GROUP_ICON[group];
          return (
            <section
              key={group}
              aria-label={group}
              className="overflow-hidden rounded-tile border border-border/70 bg-surface shadow-card"
            >
              <header className="flex items-center gap-3 border-b border-border/60 bg-surface-muted/60 px-4 py-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-pill bg-primary-soft text-primary">
                  <Icon className="h-4 w-4" aria-hidden />
                </span>
                <h3 className="flex-1 text-sm font-semibold text-fg">
                  {group}
                </h3>
                <StatusChip tone="neutral">
                  {format.number(rows.length)}
                </StatusChip>
              </header>
              <ul className="divide-y divide-border/60">
                {rows.map((i) => (
                  <li key={i.id} className="flex items-center gap-3 px-4 py-3">
                    <StatusChip
                      tone={i.severity === "error" ? "danger" : "warning"}
                      className="w-[4.5rem] shrink-0 justify-center"
                    >
                      {i.severity === "error" ? "Must fix" : "Check"}
                    </StatusChip>
                    <span className="min-w-0 flex-1 text-sm text-fg">
                      {i.text}
                    </span>
                    <Button
                      asChild
                      variant="ghost"
                      size="sm"
                      shape="pill"
                      className="shrink-0 text-primary"
                    >
                      <Link
                        to={i.to}
                        onClick={onClose}
                        aria-label={`Fix: ${i.text}`}
                      >
                        Fix
                        <ArrowRight aria-hidden />
                      </Link>
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </Drawer>
  );
}

/* ── Balance sections ─────────────────────────────────────────────────── */

function MoveRow({
  name,
  from,
  to,
}: {
  name: string;
  from: string;
  to: string;
}) {
  return (
    <span className="flex items-center gap-3">
      <PersonAvatar name={name} size="xs" />
      <span className="min-w-0 flex-1 truncate font-medium text-fg">
        {name}
      </span>
      <span className="inline-flex items-center gap-1.5 text-xs">
        <span className="rounded-pill bg-surface-muted px-2 py-0.5 tabular text-fg-muted">
          {from}
        </span>
        <ArrowRight className="h-3.5 w-3.5 text-fg-muted" aria-label="to" />
        <span className="rounded-pill bg-primary-soft px-2 py-0.5 font-semibold tabular text-primary-dark dark:text-fg">
          {to}
        </span>
      </span>
    </span>
  );
}

export function BalanceDialog({
  cls,
  onClose,
}: {
  cls: ClassView | null;
  onClose: () => void;
}) {
  const format = useFormat();
  const [rules, setRules] = useState({
    count: 3,
    byGender: true,
    byResult: true,
    keepSiblings: true,
  });
  const [streamId, setStreamId] = useState<string | null>(null);
  useEffect(() => {
    if (!cls) return;
    const stream = cls.streams[0]?.id ?? null;
    setStreamId(stream);
    setRules((r) => ({
      ...r,
      count: Math.max(
        1,
        cls.sections.filter((s) => !stream || s.streamId === stream).length,
      ),
    }));
  }, [cls?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const input = useMemo(
    () => (cls ? { classId: cls.id, streamId, ...rules } : null),
    [cls, streamId, rules],
  );
  const preview = useBalancePreview(input);
  const apply = useAcademicsWrite(academicsService.applyBalance);
  const plan = preview.data;

  const submit = async () => {
    if (!input) return;
    const moved = await report(
      apply.mutateAsync(input),
      (n) => `${format.number(n)} students moved`,
    );
    if (moved !== undefined) onClose();
  };

  return (
    <ActionDialog
      open={!!cls}
      onClose={onClose}
      wide
      icon={Scale}
      title={`Balance sections of ${cls?.name ?? ""}`}
      description="Students keep their records, results and fees. Class teachers are told."
      confirm={
        plan
          ? `Move ${format.number(plan.moves.length)} students`
          : "Move students"
      }
      aside={
        plan
          ? `${format.number(plan.moves.length)} of ${format.number(plan.counts.reduce((n, c) => n + c.total, 0))} students change section`
          : undefined
      }
      onConfirm={() => void submit()}
      disabled={!plan?.moves.length}
      busy={apply.isPending}
    >
      {cls?.hasStreams && (
        <FormField label="Stream">
          <PremiumSelect
            value={streamId ?? ""}
            onChange={(v) => setStreamId(v || null)}
            options={cls.streams.map((s) => ({ value: s.id, label: s.name }))}
          />
        </FormField>
      )}
      <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
        <FormField label="Sections">
          <NumberStepper
            value={rules.count}
            onChange={(count) => setRules((r) => ({ ...r, count }))}
            min={1}
            max={12}
            label="Number of sections"
          />
        </FormField>
        <div className="divide-y divide-border/60 rounded-tile border border-border">
          {(
            [
              ["byGender", "Even boys and girls"],
              ["byResult", "Mix previous results"],
              ["keepSiblings", "Keep siblings together"],
            ] as const
          ).map(([key, label]) => (
            <ToggleRow
              key={key}
              label={label}
              checked={rules[key]}
              onChange={(v) => setRules((r) => ({ ...r, [key]: v }))}
            />
          ))}
        </div>
      </div>
      {!plan ? (
        <Skeleton className="h-40 w-full rounded-tile" />
      ) : (
        <div
          className={cn(
            "space-y-3 transition-opacity duration-normal",
            preview.isPlaceholderData && "opacity-60",
          )}
        >
          <ul className="grid gap-2 sm:grid-cols-3">
            {plan.counts.map((c) => (
              <li
                key={c.sectionId}
                className="rounded-tile border border-border/70 bg-surface px-3 py-2.5"
              >
                <p className="flex items-center gap-2 text-sm font-semibold text-fg">
                  {c.short}
                  {c.isNew && (
                    <StatusChip tone="brand" size="sm">
                      New
                    </StatusChip>
                  )}
                </p>
                <p className="text-xs tabular text-fg-muted">
                  {format.number(c.before)} →{" "}
                  <span className="font-semibold text-fg">
                    {format.number(c.total)}
                  </span>{" "}
                  · {format.number(c.boys)} boys, {format.number(c.girls)} girls
                </p>
              </li>
            ))}
          </ul>
          {plan.emptied.length > 0 && (
            <Callout tone="warning">
              Section {plan.emptied.join(", ")} will be left empty. You can
              remove it afterwards.
            </Callout>
          )}
          <PreviewList
            title="Who moves"
            empty="The sections are already balanced."
            items={plan.moves.map((m) => ({
              id: m.studentId,
              content: (
                <MoveRow name={m.name} from={m.fromShort} to={m.toShort} />
              ),
            }))}
          />
        </div>
      )}
    </ActionDialog>
  );
}

/* ── Renumber rolls ───────────────────────────────────────────────────── */

const ORDERS: { value: RollOrder; label: string }[] = [
  { value: "name", label: "By name" },
  { value: "admission", label: "By admission" },
  { value: "rank", label: "By last rank" },
];

export function RenumberDialog({
  sections,
  onClose,
}: {
  sections: SectionView[] | null;
  onClose: () => void;
}) {
  const format = useFormat();
  const [rule, setRule] = useState<RollOrder>("name");
  const [shown, setShown] = useState("");
  useEffect(() => setShown(sections?.[0]?.id ?? ""), [sections]);
  const preview = useRenumberPreview(sections ? shown || null : null, rule);
  const apply = useAcademicsWrite((input: { ids: string[]; rule: RollOrder }) =>
    academicsService.applyRenumber(input.ids, input.rule),
  );
  const ids = sections?.map((s) => s.id) ?? [];
  const changes = preview.data?.length ?? 0;

  const submit = async () => {
    const done = await report(
      apply.mutateAsync({ ids, rule }),
      (n) => `${format.number(n)} roll numbers changed`,
    );
    if (done !== undefined) onClose();
  };

  return (
    <ActionDialog
      open={!!sections}
      onClose={onClose}
      icon={ListOrdered}
      title="Renumber roll numbers"
      description={
        sections && sections.length > 1
          ? `Applies to ${sections.map((s) => s.short).join(", ")}.`
          : `Roll numbers in ${sections?.[0]?.title ?? "this section"} are set again from 1.`
      }
      confirm="Renumber"
      aside={
        preview.data
          ? `${format.number(changes)} ${changes === 1 ? "number changes" : "numbers change"}`
          : undefined
      }
      onConfirm={() => void submit()}
      busy={apply.isPending}
    >
      <FormField label="Order">
        <SegmentedControl
          options={ORDERS}
          value={rule}
          onChange={setRule}
          ariaLabel="Order of roll numbers"
          semantics="radio"
          stretch
        />
      </FormField>
      {sections && sections.length > 1 && (
        <SegmentedControl
          options={sections.map((s) => ({ value: s.id, label: s.short }))}
          value={shown}
          onChange={setShown}
          ariaLabel="Section to preview"
          size="xs"
          variant="pills"
        />
      )}
      {!preview.data ? (
        <Skeleton className="h-32 w-full rounded-tile" />
      ) : (
        <PreviewList
          title="New roll numbers"
          empty="Roll numbers are already in this order."
          items={preview.data.map((c) => ({
            id: c.studentId,
            content: (
              <span className="flex items-center gap-3">
                <PersonAvatar name={c.name} size="xs" />
                <span className="min-w-0 flex-1 truncate font-medium text-fg">
                  {c.name}
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs">
                  <span className="rounded-pill bg-surface-muted px-2 py-0.5 tabular text-fg-muted">
                    {c.from === null ? "—" : format.number(c.from)}
                  </span>
                  <ArrowRight
                    className="h-3.5 w-3.5 text-fg-muted"
                    aria-label="becomes"
                  />
                  <span className="rounded-pill bg-primary-soft px-2 py-0.5 font-semibold tabular text-primary-dark dark:text-fg">
                    {format.number(c.to)}
                  </span>
                </span>
              </span>
            ),
          }))}
        />
      )}
    </ActionDialog>
  );
}

/* ── Move students ────────────────────────────────────────────────────── */

export function MoveStudentsDialog({
  studentIds,
  from,
  onClose,
  onMoved,
}: {
  studentIds: string[] | null;
  from: SectionView;
  onClose: () => void;
  onMoved?: () => void;
}) {
  const format = useFormat();
  const sections = useSections();
  const [target, setTarget] = useState("");
  const options = useMemo(
    () =>
      (sections.data ?? []).filter(
        (s) => s.classId === from.classId && s.id !== from.id,
      ),
    [sections.data, from],
  );
  const count = studentIds?.length ?? 0;
  // The section with the most free seats is picked first.
  useEffect(() => {
    if (!studentIds) return;
    const best = [...options].sort(
      (a, b) => b.capacity - b.students - (a.capacity - a.students),
    )[0];
    setTarget(best?.id ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentIds, options.length]);
  const preview = useMovePreview(studentIds ?? [], target);
  const apply = useAcademicsWrite((input: { ids: string[]; target: string }) =>
    academicsService.moveStudents(input.ids, input.target),
  );
  const plan = preview.data;

  const submit = async () => {
    if (!studentIds) return;
    const done = await report(
      apply.mutateAsync({ ids: studentIds, target }),
      (n) => `${format.number(n)} students moved`,
    );
    if (done !== undefined) {
      onMoved?.();
      onClose();
    }
  };

  return (
    <ActionDialog
      open={!!studentIds}
      onClose={onClose}
      wide
      icon={ArrowRightLeft}
      title={`Move ${format.number(count)} ${count === 1 ? "student" : "students"}`}
      description={`From ${from.title}. Attendance, results and fees stay with each student.`}
      confirm={plan?.target ? `Move to ${plan.target.short}` : "Move"}
      aside={
        plan?.target
          ? `${plan.target.short} will have ${format.number(plan.target.students + plan.moves.length)} of ${format.number(plan.target.capacity)} seats filled`
          : undefined
      }
      onConfirm={() => void submit()}
      disabled={!plan || plan.overCapacity || !plan.moves.length}
      busy={apply.isPending}
    >
      <FormField label={`To which section of ${from.className}?`}>
        {options.length ? (
          <div
            role="radiogroup"
            aria-label="Target section"
            className="grid gap-2 sm:grid-cols-2"
          >
            {options.map((s) => {
              const on = s.id === target;
              const free = s.capacity - s.students;
              const full = free < count;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  tabIndex={on ? 0 : -1}
                  onClick={() => setTarget(s.id)}
                  className={cn(
                    "flex items-start gap-3 rounded-tile border p-3 text-left transition-[border-color,background-color,box-shadow] duration-fast ease-out",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                    on
                      ? "border-primary bg-primary-soft/40 shadow-card"
                      : "border-border hover:border-primary/40 hover:bg-surface-muted/60",
                  )}
                >
                  <span
                    className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-pill text-sm font-semibold",
                      on
                        ? "bg-primary text-primary-foreground"
                        : "bg-surface-muted text-fg",
                    )}
                  >
                    {s.name}
                  </span>
                  <span className="min-w-0 flex-1 space-y-1">
                    <span className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-fg">
                        {s.short}
                      </span>
                      <StatusChip tone={full ? "danger" : "success"} size="sm">
                        {format.number(Math.max(0, free))} free
                      </StatusChip>
                    </span>
                    <span className="block truncate text-xs text-fg-muted">
                      {s.classTeacher?.name ?? "No class teacher"}
                    </span>
                    <CapacityBar
                      students={s.students}
                      capacity={s.capacity}
                      size="xs"
                    />
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <EmptyState
            compact
            icon={Users}
            title={`${from.className} has no other section`}
            description="Add a section to the class first."
          />
        )}
      </FormField>
      {plan?.overCapacity && (
        <Callout tone="danger">
          {plan.target.short} has {format.number(Math.max(0, plan.free))} free
          seats for {format.number(plan.moves.length)} students. Move fewer, or
          raise its seats.
        </Callout>
      )}
      {plan && (
        <PreviewList
          title={`${format.number(plan.moves.length)} moving`}
          empty="Nothing to move."
          items={plan.moves.map((m) => ({
            id: m.studentId,
            content: (
              <MoveRow name={m.name} from={m.fromShort} to={m.toShort} />
            ),
          }))}
        />
      )}
    </ActionDialog>
  );
}

/* ── Remove (archive) ─────────────────────────────────────────────────── */

export interface ArchiveTarget {
  kind: "class" | "section" | "subject";
  id: string;
  name: string;
  /** Offered when students block it ("Move students first"). */
  unblock?: { label: string; run: () => void };
}

const KIND = {
  class: "class",
  section: "section",
  subject: "subject",
} as const;

export function ArchiveDialog({
  target,
  onClose,
  onArchived,
}: {
  target: ArchiveTarget | null;
  onClose: () => void;
  onArchived?: () => void;
}) {
  const preview = useArchivePreview(
    target?.kind ?? "class",
    target?.id ?? null,
  );
  const apply = useAcademicsWrite((t: ArchiveTarget) =>
    t.kind === "class"
      ? academicsService.archiveClass(t.id)
      : t.kind === "section"
        ? academicsService.archiveSection(t.id)
        : academicsService.archiveSubject(t.id),
  );
  const impact = preview.data;
  const kind = target ? KIND[target.kind] : "record";

  const submit = async () => {
    if (!target) return;
    try {
      await apply.mutateAsync(target);
      await report(Promise.resolve(), `${target.name} removed`);
      onArchived?.();
      onClose();
    } catch (error) {
      await report(Promise.reject(error), "");
    }
  };

  return (
    <ActionDialog
      open={!!target}
      onClose={onClose}
      icon={Trash2}
      danger
      title={`Remove ${target?.name ?? ""}?`}
      description={`The ${kind} leaves every list. Its history — attendance, results and changes — is kept and can be seen in reports.`}
      confirm={`Remove ${kind}`}
      onConfirm={() => void submit()}
      disabled={!impact || impact.blocked}
      busy={apply.isPending}
    >
      {!impact ? (
        <Skeleton className="h-16 w-full rounded-tile" />
      ) : (
        <div
          className={cn(
            "rounded-tile border px-4 py-3",
            impact.blocked
              ? "border-danger/30 bg-danger-soft/50"
              : "border-warning/30 bg-warning-soft/50",
          )}
        >
          <p
            className={cn(
              "mb-1.5 flex items-center gap-2 text-sm font-semibold",
              impact.blocked ? "text-danger" : "text-warning",
            )}
          >
            <AlertTriangle className="h-4 w-4" aria-hidden />
            {impact.blocked ? "Can't remove yet" : "What happens"}
          </p>
          <ul className="list-disc space-y-1 pl-5 text-sm text-fg">
            {impact.lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      )}
      {impact?.blocked && target?.unblock && (
        <Button variant="outline" shape="pill" onClick={target.unblock.run}>
          <ArrowRightLeft aria-hidden />
          {target.unblock.label}
        </Button>
      )}
    </ActionDialog>
  );
}
