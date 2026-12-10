import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CalendarCheck,
  CalendarDays,
  ChevronDown,
  ClipboardList,
  ListOrdered,
  Pencil,
  Plus,
  Scale,
  School,
  Trash2,
  Wallet,
} from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";

import {
  ArchiveDialog,
  BalanceDialog,
  ClassDrawer,
  RenumberDialog,
  SectionDrawer,
  type ArchiveTarget,
} from "@/components/academics/dialogs";
import { CurriculumTab } from "@/components/academics/CurriculumTab";
import {
  OverviewTab,
  SectionsTab,
  TeachersTab,
} from "@/components/academics/ClassTabs";
import { OptionalTab } from "@/components/academics/OptionalTab";
import { ReadOnlyNotice, YearSelect } from "@/components/academics/shared";
import { usePermissions } from "@/components/access/useAccess";
import { RecordHistory } from "@/components/audit/RecordHistory";
import { useAcademicYear, useMay } from "@/components/academics/state";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { Dropdown } from "@/components/ui/Dropdown";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { useClassDetail } from "@/hooks/academics";
import { useMayReadHistory } from "@/hooks/audit/useAudit";
import { useFormat } from "@/hooks/useFormat";
import { useUrlState } from "@/hooks/useUrlState";
import { levelGroupLabel } from "@/lib/academics/levels";
import { panelSwap } from "@/lib/motion";
import type { ClassView } from "@/services/academicsService";

const TABS = [
  { value: "sections", label: "Sections" },
  { value: "curriculum", label: "Curriculum" },
  { value: "optional", label: "Optional Subjects" },
  { value: "teachers", label: "Teachers" },
  { value: "overview", label: "Overview" },
  { value: "history", label: "History" },
];

type MoreAction = "balance" | "renumber" | "remove";

/** Students · Sections · Class teachers · Seats used, each opening what is behind it. */
function ClassKpis({
  cls,
  readOnly,
  onTab,
}: {
  cls: ClassView;
  readOnly: boolean;
  onTab: (tab: string) => void;
}) {
  const format = useFormat();
  const seats = cls.sections.reduce((n, s) => n + s.capacity, 0);
  const used = seats ? cls.students / seats : 0;
  const withTeacher = cls.sections.filter((s) => s.classTeacher).length;
  const missing = cls.sections.length - withTeacher;
  return (
    <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
      <StaggerItem>
        <KpiCard
          highlighted
          label="Students"
          value={readOnly ? "—" : cls.students}
          format={format.number}
          footer={
            <span className="inline-flex rounded-pill bg-primary-foreground/15 px-3 py-1 text-xs font-medium text-primary-foreground">
              {format.number(seats)} seats in all
            </span>
          }
          arrow={{
            label: `Show students of ${cls.name}`,
            to: `/students/list?class=${cls.id}`,
          }}
        />
      </StaggerItem>
      <StaggerItem>
        <KpiCard
          label="Sections"
          value={cls.sections.length}
          format={format.number}
          footer={
            <p className="truncate text-body text-fg-muted">
              {cls.sections.length
                ? cls.sections.map((s) => s.name).join(" · ")
                : "None yet"}
            </p>
          }
          arrow={{
            label: "Show the sections",
            onClick: () => onTab("sections"),
          }}
        />
      </StaggerItem>
      <StaggerItem>
        <KpiCard
          label="Class Teachers"
          value={`${format.number(withTeacher)}/${format.number(cls.sections.length)}`}
          tone={missing ? "warning" : "default"}
          footer={
            <p className="text-body text-fg-muted">
              {missing
                ? `${format.number(missing)} ${missing === 1 ? "section needs" : "sections need"} one`
                : "Every section has one"}
            </p>
          }
          arrow={{
            label: "Show the teachers",
            onClick: () => onTab("teachers"),
          }}
        />
      </StaggerItem>
      <StaggerItem>
        <KpiCard
          label="Seats Used"
          value={seats && !readOnly ? format.percent(used * 100, 0) : "—"}
          footer={
            <div className="w-full space-y-1.5">
              <ProgressBar
                value={Math.min(100, used * 100)}
                max={100}
                tone={used > 1 ? "danger" : "brand"}
                label={`Seats used ${format.percent(used * 100, 0)}`}
              />
              <p className="text-body text-fg-muted">
                {format.number(Math.max(0, seats - cls.students))} seats free
              </p>
            </div>
          }
          arrow={{
            label: "Show the overview",
            onClick: () => onTab("overview"),
          }}
        />
      </StaggerItem>
    </div>
  );
}

/** Academics › one class. The tab is in ?tab=. */
export function ClassDetailPage() {
  const { classId = "" } = useParams();
  const navigate = useNavigate();
  const year = useAcademicYear();
  const may = useMay(year.readOnly);
  const { check } = usePermissions();
  const [state, update] = useUrlState({ tab: "sections" });
  const mayReadHistory = useMayReadHistory("academics");
  const detail = useClassDetail(classId, year.yearId);
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [balance, setBalance] = useState(false);
  const [renumber, setRenumber] = useState(false);
  const [archive, setArchive] = useState<ArchiveTarget | null>(null);

  const tabs = TABS.filter(
    (t) =>
      (t.value !== "history" || mayReadHistory) &&
      (t.value !== "optional" ||
        !!detail.data?.groups.length ||
        check("academics.choices.manage")),
  );
  const tab = tabs.some((t) => t.value === state.tab) ? state.tab : "sections";
  const breadcrumbs = [
    { label: "Academics" },
    { label: "Classes", to: "/academics/classes" },
    { label: detail.data?.cls.name ?? "Class" },
  ];

  if (detail.isError)
    return <ErrorState onRetry={() => void detail.refetch()} />;
  if (detail.data === null)
    return (
      <Card className="p-card">
        <EmptyState
          icon={School}
          title="Class not found"
          description="It may have been removed, belong to another school, or be outside the classes you can see."
          action={
            <Button asChild variant="outline" shape="pill">
              <Link to="/academics/classes">All classes</Link>
            </Button>
          }
        />
      </Card>
    );

  const data = detail.data;
  const cls = data?.cls;
  const first = cls?.sections[0];
  const canEdit = may("academics.classes.edit");

  return (
    <div className="space-y-grid">
      <PageHeader
        size="display"
        breadcrumbs={breadcrumbs}
        title={cls?.name ?? "Class"}
        description={
          cls && (
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>{levelGroupLabel(cls.levelGroup)}</span>
              {cls.streams.length > 0 && (
                <>
                  <span aria-hidden className="text-border">
                    •
                  </span>
                  <span>{cls.streams.map((s) => s.name).join(", ")}</span>
                </>
              )}
              <span aria-hidden className="text-border">
                •
              </span>
              <span>
                {cls.dailyOps
                  ? "Daily attendance, timetable and exams"
                  : "Enrolment only"}
              </span>
            </span>
          )
        }
        actions={
          <>
            <YearSelect year={year} />
            {cls && canEdit && (
              <>
                <Dropdown<MoreAction>
                  trigger={
                    <Button variant="outline" size="lg" shape="pill">
                      More <ChevronDown aria-hidden />
                    </Button>
                  }
                  items={[
                    {
                      value: "balance",
                      label: "Balance sections",
                      icon: Scale,
                    },
                    {
                      value: "renumber",
                      label: "Renumber rolls",
                      icon: ListOrdered,
                    },
                    {
                      value: "remove",
                      label: "Remove class",
                      icon: Trash2,
                      tone: "danger",
                      separated: true,
                    },
                  ]}
                  onSelect={(v) =>
                    v === "balance"
                      ? setBalance(true)
                      : v === "renumber"
                        ? setRenumber(true)
                        : setArchive({
                            kind: "class",
                            id: cls.id,
                            name: cls.name,
                          })
                  }
                />
                <Button
                  variant="outline"
                  size="lg"
                  shape="pill"
                  onClick={() => setAdding(true)}
                >
                  <Plus aria-hidden /> Add Section
                </Button>
                <Button size="lg" shape="pill" onClick={() => setEditing(true)}>
                  <Pencil aria-hidden /> Edit Class
                </Button>
              </>
            )}
          </>
        }
      />
      <ReadOnlyNotice year={year} />
      {!data || !cls ? (
        <div className="space-y-grid" aria-busy="true">
          <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <KpiCardSkeleton key={i} />
            ))}
          </div>
          <Skeleton className="h-72 w-full rounded-card" />
        </div>
      ) : (
        <Stagger className="space-y-grid">
          <ClassKpis
            cls={cls}
            readOnly={year.readOnly}
            onTab={(t) => update({ tab: t })}
          />

          <StaggerItem className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-sm text-fg-muted">Open in</span>
            {first && cls.dailyOps && (
              <>
                {check("timetable.view") && (
                  <Button asChild variant="outline" size="sm" shape="pill">
                    <Link
                      to={`/timetable/class/${cls.id}/${first.id.slice(cls.id.length + 1)}`}
                    >
                      <CalendarDays aria-hidden /> Timetable
                    </Link>
                  </Button>
                )}
                {check("attendance.view") && (
                  <Button asChild variant="outline" size="sm" shape="pill">
                    <Link to={`/attendance/students?class=${cls.id}`}>
                      <CalendarCheck aria-hidden /> Attendance
                    </Link>
                  </Button>
                )}
                {check("exams.view") && (
                  <Button asChild variant="outline" size="sm" shape="pill">
                    <Link to={`/exams/results?section=${first.id}`}>
                      <ClipboardList aria-hidden /> Results
                    </Link>
                  </Button>
                )}
              </>
            )}
            {check("fees.view") && first && (
              <Button asChild variant="outline" size="sm" shape="pill">
                <Link to={`/finance/assign?class=${first.id}`}>
                  <Wallet aria-hidden /> Fees
                </Link>
              </Button>
            )}
          </StaggerItem>

          <StaggerItem className="max-w-full overflow-x-auto">
            <SegmentedControl
              options={tabs.map((t) => ({
                ...t,
                count: t.value === "sections" ? cls.sections.length : undefined,
              }))}
              value={tab}
              onChange={(v) => update({ tab: v })}
              variant="pills"
              size="md"
              ariaLabel="Class details"
            />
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
                {tab === "sections" && (
                  <SectionsTab
                    cls={cls}
                    canEdit={canEdit}
                    onMoveFirst={(section) =>
                      navigate(
                        `/academics/classes/${cls.id}/sections/${section.id}?move=all`,
                      )
                    }
                  />
                )}
                {tab === "curriculum" && (
                  <CurriculumTab
                    classId={cls.id}
                    yearId={year.yearId}
                    readOnly={year.readOnly}
                  />
                )}
                {tab === "optional" && (
                  <OptionalTab classId={cls.id} readOnly={year.readOnly} />
                )}
                {tab === "teachers" && (
                  <TeachersTab
                    cls={cls}
                    matrix={data.matrix}
                    subjects={data.subjects}
                    canEdit={canEdit}
                  />
                )}
                {tab === "overview" && <OverviewTab cls={cls} />}
                {tab === "history" && (
                  <RecordHistory
                    module="academics"
                    ids={[cls.id, ...cls.sections.map((s) => s.id)]}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </StaggerItem>

          <ClassDrawer
            open={editing}
            onClose={() => setEditing(false)}
            cls={cls}
            taken={[]}
          />
          <SectionDrawer
            open={adding}
            onClose={() => setAdding(false)}
            cls={cls}
          />
          <BalanceDialog
            cls={balance ? cls : null}
            onClose={() => setBalance(false)}
          />
          <RenumberDialog
            sections={renumber ? cls.sections : null}
            onClose={() => setRenumber(false)}
          />
          <ArchiveDialog
            target={archive}
            onClose={() => setArchive(null)}
            onArchived={() => navigate("/academics/classes", { replace: true })}
          />
        </Stagger>
      )}
    </div>
  );
}
