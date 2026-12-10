import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRightLeft,
  BookOpen,
  CalendarDays,
  ChevronDown,
  ExternalLink,
  Flag,
  ListOrdered,
  Pencil,
  Printer,
  School,
  Trash2,
  UserPlus,
} from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";

import {
  ArchiveDialog,
  MoveStudentsDialog,
  RenumberDialog,
  SectionDrawer,
  type ArchiveTarget,
} from "@/components/academics/dialogs";
import {
  ActionDialog,
  CapacityBar,
  ReadOnlyNotice,
  SubjectDot,
  TeacherName,
  YearSelect,
} from "@/components/academics/shared";
import {
  SyllabusProgressBar,
  SyllabusStateChip,
} from "@/components/academics/SyllabusProgressBar";
import { usePermissions } from "@/components/access/useAccess";
import { RecordHistory } from "@/components/audit/RecordHistory";
import {
  HOUSE_BG,
  report,
  useAcademicYear,
  useMay,
} from "@/components/academics/state";
import { PageHeader } from "@/components/layout/PageHeader";
import {
  TimetableGrid,
  type TimetableGridRow,
} from "@/components/timetable/TimetableGrid";
import { PersonAvatar } from "@/components/ui/avatar";
import { BulkActionBar } from "@/components/ui/BulkActionBar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Dropdown } from "@/components/ui/Dropdown";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { FormField } from "@/components/ui/form-field";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import {
  useAcademicsWrite,
  useClasses,
  useSectionDetail,
} from "@/hooks/academics";
import { useMayReadHistory } from "@/hooks/audit/useAudit";
import { useClassTimetable } from "@/hooks/timetable/useTimetable";
import { useFormat } from "@/hooks/useFormat";
import { useUrlState } from "@/hooks/useUrlState";
import { panelSwap } from "@/lib/motion";
import { DAY_LONG, DAY_SHORT } from "@/components/timetable/meta";
import { SCHOOL_DAYS } from "@/lib/timetable/week";
import { academicsHousesService } from "@/services/academicsLearningService";
import { academicsService } from "@/services/academicsService";
import type { SectionView } from "@/services/academicsFacts";
import type { SchoolDay } from "@/types/timetable";

type Detail = NonNullable<
  Awaited<ReturnType<typeof academicsService.getSection>>
>;
type Student = Detail["students"][number];

const TABS = [
  { value: "students", label: "Students" },
  { value: "teachers", label: "Subject Teachers" },
  { value: "timetable", label: "Timetable" },
  { value: "overview", label: "Overview" },
  { value: "history", label: "History" },
];

/** "4A" → "A": the section part of a section id, as Timetable and Attendance routes use it. */
const secOf = (section: SectionView) =>
  section.id.slice(section.classId.length + 1);

/* ── Students ─────────────────────────────────────────────────────────── */

function StudentsTab({
  data,
  may,
  onMove,
  emptyActions,
}: {
  data: Detail;
  may: ReturnType<typeof useMay>;
  onMove: (ids: string[]) => void;
  emptyActions?: ReactNode;
}) {
  const format = useFormat();
  const navigate = useNavigate();
  const { section, subjects, groups, houses } = data;
  const [selected, setSelected] = useState<string[]>([]);
  const [dialog, setDialog] = useState<"optional" | "house" | null>(null);
  const [groupId, setGroupId] = useState("");
  const [value, setValue] = useState("");
  const setChoice = useAcademicsWrite(
    (i: { groupId: string; ids: string[]; subjectId: string }) =>
      academicsService.setChoice(i.groupId, i.ids, i.subjectId),
  );
  const assign = useAcademicsWrite((i: { ids: string[]; houseId: string }) =>
    academicsHousesService.assignHouse(i.ids, i.houseId),
  );
  const subject = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects],
  );
  const openGroups = groups.filter((g) => !g.locked);
  const group = openGroups.find((g) => g.id === groupId) ?? openGroups[0];
  const close = () => {
    setDialog(null);
    setValue("");
  };

  const apply = async () => {
    const done =
      dialog === "optional" && group
        ? await report(
            setChoice.mutateAsync({
              groupId: group.id,
              ids: selected,
              subjectId: value,
            }),
            (r) =>
              `${format.number(r.changed)} choices changed${r.waitlisted ? `, ${format.number(r.waitlisted)} on the waiting list` : ""}`,
          )
        : await report(
            assign.mutateAsync({ ids: selected, houseId: value }),
            (n) => `${format.number(n)} students assigned`,
          );
    if (done !== undefined) {
      setSelected([]);
      close();
    }
  };

  const columns: DataTableColumn<Student>[] = [
    {
      key: "roll",
      header: "Roll",
      width: "w-16",
      render: (s) => format.number(s.roll),
      sortValue: (s) => s.roll,
    },
    {
      key: "student",
      header: "Student",
      card: "title",
      sortValue: (s) => s.name,
      render: (s) => {
        const body = (
          <span className="flex items-center gap-2">
            <PersonAvatar name={s.name} src={s.photoUrl} size="xs" />
            <span className="truncate font-medium">{s.name}</span>
          </span>
        );
        return s.hasProfile ? (
          <Link
            to={`/students/${s.id}`}
            onClick={(e) => e.stopPropagation()}
            className="hover:text-primary"
          >
            {body}
          </Link>
        ) : (
          body
        );
      },
    },
    {
      key: "gender",
      header: "Gender",
      render: (s) => s.gender,
      sortValue: (s) => s.gender,
      hideOnMobile: true,
    },
    ...(groups.length
      ? [
          {
            key: "optional",
            header: "Optional subject",
            render: (s: Student) =>
              s.optional.length ? (
                <span className="flex flex-wrap gap-1">
                  {s.optional.map((o) => (
                    <StatusChip key={o.groupId} tone="neutral" size="sm">
                      <SubjectDot
                        colorIndex={subject.get(o.subjectId)?.colorIndex ?? 1}
                        className="mr-1"
                      />
                      {subject.get(o.subjectId)?.shortName ?? o.subjectId}
                    </StatusChip>
                  ))}
                </span>
              ) : (
                <span className="text-warning">Not chosen</span>
              ),
          },
        ]
      : []),
    ...(houses.length
      ? [
          {
            key: "house",
            header: "House",
            sortValue: (s: Student) => s.house?.name ?? "",
            render: (s: Student) =>
              s.house ? (
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden
                    className={`h-2.5 w-2.5 rounded-pill ${HOUSE_BG[s.house.colorToken]}`}
                  />
                  {s.house.name}
                </span>
              ) : (
                <span className="text-fg-muted">Unassigned</span>
              ),
          },
        ]
      : []),
    {
      key: "attendance",
      header: "Attendance",
      align: "right",
      sortValue: (s) => s.attendance,
      render: (s) => format.percent(s.attendance, 0),
    },
    {
      key: "gpa",
      header: data.examName ? "Last GPA" : "GPA",
      align: "right",
      sortValue: (s) => s.gpa ?? -1,
      render: (s) =>
        s.gpa === null ? "—" : format.number(s.gpa, { decimals: 2 }),
    },
  ];

  const canMove = may("academics.classes.edit");
  const canChoose = may("academics.choices.manage") && openGroups.length > 0;
  const canHouse = may("academics.houses.manage") && houses.length > 0;

  return (
    <Card
      title="Students"
      subtitle={`${format.number(data.students.length)} in ${section.title} · roll order`}
    >
      <DataTable
        columns={columns}
        rows={data.students}
        onRowClick={(s) => s.hasProfile && navigate(`/students/${s.id}`)}
        rowKey={(s) => s.id}
        caption={`Students of ${section.title}`}
        cardsOnPhone
        minWidth="min-w-[44rem]"
        selection={
          canMove || canChoose || canHouse
            ? { selected, onChange: setSelected }
            : undefined
        }
        empty={{
          icon: UserPlus,
          title: "No students in this section yet",
          description:
            "Admit new students, or move them in from another section of this class.",
          action: emptyActions,
        }}
      />
      <BulkActionBar
        count={selected.length}
        onClear={() => setSelected([])}
        actions={[
          ...(canMove
            ? [
                {
                  label: "Move to section",
                  icon: ArrowRightLeft,
                  onClick: () => onMove(selected),
                },
              ]
            : []),
          ...(canChoose
            ? [
                {
                  label: "Change optional subject",
                  icon: BookOpen,
                  onClick: () => setDialog("optional"),
                },
              ]
            : []),
          ...(canHouse
            ? [
                {
                  label: "Assign house",
                  icon: Flag,
                  onClick: () => setDialog("house"),
                },
              ]
            : []),
        ]}
      />
      <ActionDialog
        open={!!dialog}
        onClose={close}
        title={
          dialog === "optional" ? "Change optional subject" : "Assign house"
        }
        description={`${format.number(selected.length)} selected`}
        confirm="Apply"
        onConfirm={() => void apply()}
        disabled={!value}
        busy={setChoice.isPending || assign.isPending}
      >
        {dialog === "optional" && group && (
          <>
            {openGroups.length > 1 && (
              <FormField label="Group">
                <PremiumSelect
                  value={group.id}
                  onChange={(v) => (setGroupId(v), setValue(""))}
                  options={openGroups.map((g) => ({
                    value: g.id,
                    label: g.name,
                  }))}
                />
              </FormField>
            )}
            <FormField label="Subject">
              <PremiumSelect
                value={value}
                onChange={setValue}
                placeholder="Choose a subject"
                options={group.subjectIds.map((id) => ({
                  value: id,
                  label: subject.get(id)?.name ?? id,
                }))}
              />
            </FormField>
          </>
        )}
        {dialog === "house" && (
          <FormField label="House">
            <PremiumSelect
              value={value}
              onChange={setValue}
              placeholder="Choose a house"
              options={houses.map((h) => ({ value: h.id, label: h.name }))}
            />
          </FormField>
        )}
      </ActionDialog>
    </Card>
  );
}

/* ── Subject teachers ─────────────────────────────────────────────────── */

function TeachersTab({ data }: { data: Detail }) {
  const format = useFormat();
  const { section } = data;
  const subject = new Map(data.subjects.map((s) => [s.id, s]));
  const curriculum = `/academics/classes/${section.classId}?tab=curriculum`;
  const columns: DataTableColumn<Detail["teachers"][number]>[] = [
    {
      key: "subject",
      header: "Subject",
      card: "title",
      render: (r) => (
        <Link
          to={curriculum}
          className="inline-flex items-center gap-2 font-medium transition-colors duration-fast hover:text-primary"
        >
          <SubjectDot colorIndex={subject.get(r.subjectId)?.colorIndex ?? 1} />
          {subject.get(r.subjectId)?.name ?? r.subjectId}
        </Link>
      ),
    },
    {
      key: "teacher",
      header: "Teacher",
      render: (r) => <TeacherName teacher={r.teacher} link />,
    },
    {
      key: "periods",
      header: "Periods a week",
      align: "right",
      width: "w-36",
      render: (r) => (
        <span className="tabular">{format.number(r.periodsPerWeek)}</span>
      ),
    },
  ];
  const periods = data.teachers.reduce((n, r) => n + r.periodsPerWeek, 0);
  return (
    <Card
      title="Subject teachers"
      subtitle={`${format.number(data.teachers.length)} subjects · ${format.number(periods)} periods a week`}
      arrow={{ label: "Open the curriculum", to: curriculum }}
    >
      <DataTable
        columns={columns}
        rows={data.teachers}
        rowKey={(r) => r.subjectId}
        caption="Subject teachers"
        cardsOnPhone
        empty={{
          icon: BookOpen,
          title: "No subjects in the curriculum yet",
          action: (
            <Button asChild variant="outline" shape="pill">
              <Link to={curriculum}>Set up the curriculum</Link>
            </Button>
          ),
        }}
      />
    </Card>
  );
}

/* ── Timetable ────────────────────────────────────────────────────────── */

function TimetableTab({ section }: { section: SectionView }) {
  const { check } = usePermissions();
  const query = useClassTimetable(section.classId, section.id, "view");
  const data = query.data;
  const columns = useMemo(
    () => [...(data?.schedule.slots ?? [])].sort((a, b) => a.order - b.order),
    [data],
  );
  const byCell = useMemo(
    () =>
      new Map((data?.lessons ?? []).map((l) => [`${l.day}|${l.slotId}`, l])),
    [data],
  );
  const lessonAt = useCallback(
    (rowId: string, slotId: string) => byCell.get(`${rowId}|${slotId}`) ?? null,
    [byCell],
  );
  const isOpen = useCallback(
    (rowId: string, slotId: string) =>
      data?.slotsByDay[Number(rowId) as SchoolDay]?.some(
        (s) => s.id === slotId,
      ) ?? false,
    [data],
  );
  const rows: TimetableGridRow[] = SCHOOL_DAYS.map((d) => ({
    id: String(d),
    label: DAY_SHORT[d],
    ariaLabel: DAY_LONG[d],
  }));
  const open = `/timetable/class/${section.classId}/${secOf(section)}`;

  return (
    <Card
      title="Weekly timetable"
      subtitle="Published version, read-only"
      actions={
        check("timetable.view") ? (
          <Button asChild variant="outline" size="sm" shape="pill">
            <Link to={open}>
              Open in Timetable <ExternalLink aria-hidden />
            </Link>
          </Button>
        ) : undefined
      }
    >
      {query.isPending && section.dailyOps ? (
        <Skeleton className="h-72 w-full" />
      ) : data && data.lessons.length ? (
        <div className="overflow-x-auto">
          <TimetableGrid
            caption={`${section.short} weekly timetable`}
            columns={columns}
            rows={rows}
            lessonAt={lessonAt}
            isOpen={isOpen}
            emptyCell="blank"
          />
        </div>
      ) : (
        <EmptyState
          icon={CalendarDays}
          title="No timetable yet"
          description={
            section.dailyOps
              ? "This section has no published lessons. Generate or build them in Timetable."
              : "This class does not follow a timetable."
          }
          action={
            section.dailyOps && check("timetable.view") ? (
              <Button asChild variant="outline" shape="pill">
                <Link to={open}>Build the timetable</Link>
              </Button>
            ) : undefined
          }
          compact
        />
      )}
    </Card>
  );
}

/* ── Overview ─────────────────────────────────────────────────────────── */

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <dt className="text-sm text-fg-muted">{label}</dt>
      <dd className="min-w-0 text-right text-sm font-medium text-fg">
        {children}
      </dd>
    </div>
  );
}

function OverviewTab({ data, readOnly }: { data: Detail; readOnly: boolean }) {
  const format = useFormat();
  const { section } = data;
  const subject = new Map(data.subjects.map((s) => [s.id, s]));
  return (
    <div className="grid gap-grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <Card title="Section details" subtitle={section.className}>
        <dl className="divide-y divide-border/60">
          <Fact label="Class">
            <Link
              to={`/academics/classes/${section.classId}`}
              className="hover:text-primary"
            >
              {section.className}
            </Link>
          </Fact>
          <Fact label="Section">{section.name}</Fact>
          <Fact label="Class teacher">
            <TeacherName
              teacher={section.classTeacher}
              missing="Not assigned"
              link
            />
          </Fact>
          <Fact label="Room">
            {section.roomName ?? <span className="text-fg-muted">No room</span>}
          </Fact>
          <Fact label="Shift">
            {section.shift === "morning" ? "Morning" : "Day"}
          </Fact>
          <Fact label="Boys · Girls">
            <span className="tabular">
              {format.number(section.boys)} · {format.number(section.girls)}
            </span>
          </Fact>
          <Fact label="Seats">
            {readOnly ? (
              "—"
            ) : (
              <CapacityBar
                students={section.students}
                capacity={section.capacity}
                showText
                className="ml-auto w-44"
              />
            )}
          </Fact>
          <Fact label="Daily attendance and timetable">
            {section.dailyOps ? "Yes" : "No"}
          </Fact>
        </dl>
      </Card>
      <Card
        title="Syllabus"
        subtitle="The line marks where the plan expects each subject today"
        arrow={{
          label: "Open syllabus progress",
          to: `/academics/syllabus?class=${section.classId}&tab=progress`,
        }}
      >
        {data.syllabus.length ? (
          <ul className="space-y-1">
            {data.syllabus.map((s) => (
              <li key={s.subjectId}>
                <Link
                  to={`/academics/syllabus?class=${section.classId}&subject=${s.subjectId}&tab=progress`}
                  className="grid grid-cols-[7rem_1fr_auto] items-center gap-3 rounded-control px-2 py-2 text-sm transition-colors duration-fast hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                >
                  <span className="flex min-w-0 items-center gap-2 font-medium text-fg">
                    <SubjectDot
                      colorIndex={subject.get(s.subjectId)?.colorIndex ?? 1}
                    />
                    <span className="truncate">
                      {subject.get(s.subjectId)?.shortName}
                    </span>
                  </span>
                  <SyllabusProgressBar
                    actual={s.actual}
                    expected={s.expected}
                    state={s.state}
                    label={subject.get(s.subjectId)?.name ?? s.subjectId}
                  />
                  <SyllabusStateChip state={s.state} />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={BookOpen}
            title="No chapters planned"
            description="Plan chapters in Syllabus to track progress here."
            compact
          />
        )}
      </Card>
    </div>
  );
}

/* ── Headline figures ─────────────────────────────────────────────────── */

function SectionKpis({
  data,
  readOnly,
  onStudents,
  onAssign,
}: {
  data: Detail;
  readOnly: boolean;
  onStudents: () => void;
  onAssign?: () => void;
}) {
  const format = useFormat();
  const { section, students } = data;
  const attendance = students.length
    ? students.reduce((n, s) => n + s.attendance, 0) / students.length
    : null;
  const graded = students.filter((s) => s.gpa !== null);
  const gpa = graded.length
    ? graded.reduce((n, s) => n + (s.gpa ?? 0), 0) / graded.length
    : null;
  const free = section.capacity - section.students;
  const teacher = section.classTeacher;

  return (
    <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
      <StaggerItem>
        <KpiCard
          highlighted
          label="Students"
          value={section.students}
          format={format.number}
          footer={
            <span className="inline-flex rounded-pill bg-primary-foreground/15 px-3 py-1 text-xs font-medium text-primary-foreground">
              {readOnly
                ? `${format.number(section.boys)} boys · ${format.number(section.girls)} girls`
                : free >= 0
                  ? `${format.number(free)} of ${format.number(section.capacity)} seats free`
                  : `${format.number(-free)} over ${format.number(section.capacity)} seats`}
            </span>
          }
          arrow={{ label: "Show the students", onClick: onStudents }}
        />
      </StaggerItem>
      <StaggerItem>
        <KpiCard
          label="Class Teacher"
          body={
            teacher ? (
              <span className="flex min-w-0 items-center gap-3 pt-1">
                <PersonAvatar
                  name={teacher.name}
                  src={teacher.photoUrl}
                  size="md"
                />
                <span className="min-w-0">
                  <span className="block truncate text-lg font-semibold text-fg">
                    {teacher.name}
                  </span>
                  <span className="block text-body text-fg-muted">
                    Looks after {section.short}
                  </span>
                </span>
              </span>
            ) : (
              <span className="block pt-1">
                <span className="block text-lg font-semibold text-warning">
                  Not assigned
                </span>
                <span className="block text-body text-fg-muted">
                  Every section needs one
                </span>
              </span>
            )
          }
          arrow={
            teacher
              ? {
                  label: `Open ${teacher.name}'s profile`,
                  to: `/teachers/${teacher.id}`,
                }
              : onAssign
                ? { label: "Assign a class teacher", onClick: onAssign }
                : undefined
          }
        />
      </StaggerItem>
      <StaggerItem>
        <KpiCard
          label="Attendance This Term"
          value={attendance === null ? "—" : format.percent(attendance, 0)}
          footer={
            attendance === null ? (
              <p className="text-body text-fg-muted">No students yet</p>
            ) : (
              <div className="w-full space-y-1.5">
                <ProgressBar
                  value={attendance}
                  max={100}
                  tone="brand"
                  label={`Attendance ${format.percent(attendance, 0)}`}
                />
                <p className="text-body text-fg-muted">
                  Average across {format.number(students.length)} students
                </p>
              </div>
            )
          }
          arrow={
            section.dailyOps
              ? {
                  label: "Open the attendance register",
                  to: `/attendance/students/${section.classId}/${secOf(section)}`,
                }
              : undefined
          }
        />
      </StaggerItem>
      <StaggerItem>
        <KpiCard
          label="Average GPA"
          value={gpa === null ? "—" : format.number(gpa, { decimals: 2 })}
          footer={
            <p className="truncate text-body text-fg-muted">
              {data.examName ?? "No published results yet"}
            </p>
          }
          arrow={{
            label: "Open the results",
            to: `/exams/results?section=${section.id}`,
          }}
        />
      </StaggerItem>
    </div>
  );
}

/* ── Page ─────────────────────────────────────────────────────────────── */

type MoreAction = "renumber" | "move" | "remove";

/** Academics › Classes › one class › one section. */
export function SectionDetailPage() {
  const { classId = "", sectionId = "" } = useParams();
  const navigate = useNavigate();
  const year = useAcademicYear();
  const may = useMay(year.readOnly);
  const { check } = usePermissions();
  const [state, update] = useUrlState({ tab: "students", move: "" });
  const mayReadHistory = useMayReadHistory("academics");
  const detail = useSectionDetail(sectionId, year.yearId);
  const classes = useClasses(year.yearId);
  const [moving, setMoving] = useState<string[] | null>(null);
  const [renumber, setRenumber] = useState<SectionView[] | null>(null);
  const [editing, setEditing] = useState(false);
  const [archive, setArchive] = useState<ArchiveTarget | null>(null);

  const data = detail.data;
  const section = data?.section;
  const cls = classes.data?.find((c) => c.id === classId) ?? null;
  const tabs = TABS.filter((t) => t.value !== "history" || mayReadHistory);
  const tab = tabs.some((t) => t.value === state.tab) ? state.tab : "students";
  const canEdit = may("academics.classes.edit");
  const everyone = data?.students.map((s) => s.id) ?? [];

  // "Move students first" from a remove attempt opens the dialog with everyone.
  useEffect(() => {
    if (
      state.move !== "all" ||
      !data?.students.length ||
      !may("academics.classes.edit")
    )
      return;
    setMoving(data.students.map((s) => s.id));
    update({ move: "" });
  }, [state.move, data, may, update]);

  if (detail.isError)
    return <ErrorState onRetry={() => void detail.refetch()} />;
  if (data === null)
    return (
      <Card className="p-card">
        <EmptyState
          icon={School}
          title="Section not found"
          description="It may have been removed, or it is outside the classes you can see."
          action={
            <Button asChild variant="outline" shape="pill">
              <Link to="/academics/classes">All classes</Link>
            </Button>
          }
        />
      </Card>
    );

  const askRemove = () =>
    section &&
    setArchive({
      kind: "section",
      id: section.id,
      name: `Section ${section.short}`,
      unblock: section.students
        ? {
            label: "Move students first",
            run: () => (setArchive(null), setMoving(everyone)),
          }
        : undefined,
    });
  const onMore = (action: MoreAction) => {
    if (!section) return;
    if (action === "renumber") setRenumber([section]);
    else if (action === "move") setMoving(everyone);
    else askRemove();
  };

  const description = section && (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span>{section.shift === "morning" ? "Morning shift" : "Day shift"}</span>
      <span aria-hidden className="text-border">
        •
      </span>
      <span>{section.roomName ?? "No room"}</span>
      <span aria-hidden className="text-border">
        •
      </span>
      <span className="inline-flex items-center gap-1.5">
        Class teacher:{" "}
        <TeacherName
          teacher={section.classTeacher}
          missing="Not assigned"
          link
        />
      </span>
    </span>
  );

  const emptyActions =
    section && canEdit ? (
      <div className="flex flex-wrap justify-center gap-2">
        {check("students.create") && (
          <Button asChild shape="pill">
            <Link to="/students/new">
              <UserPlus aria-hidden /> Admit a student
            </Link>
          </Button>
        )}
        <Button variant="outline" shape="pill" onClick={askRemove}>
          <Trash2 aria-hidden /> Remove this section
        </Button>
      </div>
    ) : undefined;

  return (
    <div className="space-y-grid">
      <PageHeader
        size="display"
        breadcrumbs={[
          { label: "Academics" },
          { label: "Classes", to: "/academics/classes" },
          {
            label: section?.className ?? "Class",
            to: `/academics/classes/${classId}`,
          },
          { label: section ? `Section ${section.name}` : "Section" },
        ]}
        title={section?.title ?? "Section"}
        description={description}
        actions={
          section && (
            <>
              <YearSelect year={year} />
              {check("students.view") && (
                <Button asChild variant="outline" size="lg" shape="pill">
                  <Link
                    to={`/reports/run/class-list-contacts?classId=${section.classId}&sectionId=${section.id}`}
                  >
                    <Printer aria-hidden /> Print Class List
                  </Link>
                </Button>
              )}
              {canEdit && (
                <>
                  <Dropdown<MoreAction>
                    trigger={
                      <Button variant="outline" size="lg" shape="pill">
                        More <ChevronDown aria-hidden />
                      </Button>
                    }
                    items={[
                      {
                        value: "renumber",
                        label: "Renumber rolls",
                        icon: ListOrdered,
                      },
                      ...(data?.students.length
                        ? [
                            {
                              value: "move" as const,
                              label: "Move students",
                              icon: ArrowRightLeft,
                            },
                          ]
                        : []),
                      {
                        value: "remove",
                        label: "Remove section",
                        icon: Trash2,
                        tone: "danger",
                        separated: true,
                      },
                    ]}
                    onSelect={onMore}
                  />
                  <Button
                    size="lg"
                    shape="pill"
                    onClick={() => setEditing(true)}
                  >
                    <Pencil aria-hidden /> Edit Section
                  </Button>
                </>
              )}
            </>
          )
        }
      />
      <ReadOnlyNotice year={year} />

      {!data || !section ? (
        <div className="space-y-grid" aria-busy="true">
          <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <KpiCardSkeleton key={i} />
            ))}
          </div>
          <Skeleton className="h-80 w-full rounded-card" />
        </div>
      ) : (
        <Stagger className="space-y-grid">
          <SectionKpis
            data={data}
            readOnly={year.readOnly}
            onStudents={() => update({ tab: "students" })}
            onAssign={canEdit ? () => setEditing(true) : undefined}
          />

          <StaggerItem>
            <div className="max-w-full overflow-x-auto">
              <SegmentedControl
                options={tabs.map((t) => ({
                  ...t,
                  count:
                    t.value === "students"
                      ? data.students.length
                      : t.value === "teachers"
                        ? data.teachers.length
                        : undefined,
                }))}
                value={tab}
                onChange={(v) => update({ tab: v })}
                variant="pills"
                size="md"
                ariaLabel="Section details"
              />
            </div>
          </StaggerItem>

          <StaggerItem>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={tab}
                variants={panelSwap}
                initial="hidden"
                animate="show"
                exit="exit"
              >
                {tab === "students" && (
                  <StudentsTab
                    data={data}
                    may={may}
                    onMove={setMoving}
                    emptyActions={emptyActions}
                  />
                )}
                {tab === "teachers" && <TeachersTab data={data} />}
                {tab === "timetable" && <TimetableTab section={section} />}
                {tab === "overview" && (
                  <OverviewTab data={data} readOnly={year.readOnly} />
                )}
                {tab === "history" && (
                  <RecordHistory module="academics" ids={[section.id]} />
                )}
              </motion.div>
            </AnimatePresence>
          </StaggerItem>
        </Stagger>
      )}

      {section && (
        <>
          <MoveStudentsDialog
            studentIds={moving}
            from={section}
            onClose={() => setMoving(null)}
          />
          <RenumberDialog
            sections={renumber}
            onClose={() => setRenumber(null)}
          />
          <SectionDrawer
            open={editing}
            onClose={() => setEditing(false)}
            cls={cls}
            section={section}
          />
          <ArchiveDialog
            target={archive}
            onClose={() => setArchive(null)}
            onArchived={() =>
              navigate(`/academics/classes/${classId}`, { replace: true })
            }
          />
        </>
      )}
    </div>
  );
}
