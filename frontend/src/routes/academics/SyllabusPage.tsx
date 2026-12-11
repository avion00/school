import { useMemo } from "react";
import { BookOpenCheck, Download, Grid3x3 } from "lucide-react";
import { toast } from "sonner";

import { ReadOnlyNotice, YearSelect } from "@/components/academics/shared";
import { useAcademicYear } from "@/components/academics/state";
import { SchoolProgress } from "@/components/academics/syllabus/SchoolProgress";
import { SyllabusWorkspace } from "@/components/academics/syllabus/SyllabusWorkspace";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Dropdown } from "@/components/ui/Dropdown";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { useSyllabusMatrix, useSyllabusOptions } from "@/hooks/academics";
import { useFormat } from "@/hooks/useFormat";
import { useUrlState } from "@/hooks/useUrlState";
import { downloadTable } from "@/lib/exportTable";
import { SYLLABUS_STATE_LABEL } from "@/lib/academics/syllabus";
import { academicsSyllabusService } from "@/services/academicsLearningService";

function Kpis({ yearId, onBehind }: { yearId?: string; onBehind: () => void }) {
  const format = useFormat();
  const matrix = useSyllabusMatrix(yearId);
  const options = useSyllabusOptions(yearId);
  const stats = useMemo(() => {
    const d = matrix.data;
    if (!d || !options.data) return null;
    const cells = d.cells;
    const chapters = options.data.classes.reduce((n, c) => n + c.subjects.reduce((m, s) => m + s.chapters, 0), 0);
    const empty = options.data.classes.reduce((n, c) => n + c.subjects.filter((s) => !s.chapters).length, 0);
    const average = cells.length ? Math.round(cells.reduce((n, c) => n + c.actual, 0) / cells.length) : 0;
    const expected = cells.length ? Math.round(cells.reduce((n, c) => n + c.expected, 0) / cells.length) : 0;
    const behind = new Set(cells.filter((c) => c.state === "behind").map((c) => c.sectionId)).size;
    const onTrack = cells.filter((c) => c.state !== "behind").length;
    const left = cells.reduce((n, c) => n + (c.remainingByTerm[d.currentTerm] ?? 0), 0);
    return { chapters, empty, average, expected, behind, onTrack, total: cells.length, left, term: d.terms[d.currentTerm]?.name ?? "this term" };
  }, [matrix.data, options.data]);

  if (!stats)
    return (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <KpiCardSkeleton key={i} />
        ))}
      </div>
    );
  return (
    <Stagger className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StaggerItem>
        <KpiCard highlighted label="Syllabus Covered" value={stats.average} format={(n) => format.percent(n, 0)} footer={`${format.percent(stats.expected, 0)} expected by today`} />
      </StaggerItem>
      <StaggerItem>
        <KpiCard label="Chapters Planned" value={stats.chapters} footer={stats.empty ? `${format.number(stats.empty)} subjects still without chapters` : "Every subject has a plan"} tone={stats.empty ? "warning" : undefined} />
      </StaggerItem>
      <StaggerItem>
        <KpiCard label="On Track" value={stats.onTrack} footer={`of ${format.number(stats.total)} section subjects`} />
      </StaggerItem>
      <StaggerItem>
        <KpiCard label="Sections Behind" value={stats.behind} tone={stats.behind ? "warning" : undefined} footer={`${format.number(stats.left)} chapters left in ${stats.term}`} arrow={stats.behind ? { label: "Show sections behind", onClick: onBehind } : undefined} />
      </StaggerItem>
    </Stagger>
  );
}

/** Academics › Syllabus. State in ?view=&class=&subject=&term=&tab=&section=&level=&only=&q=. */
export function SyllabusPage() {
  const year = useAcademicYear();
  const [state, update] = useUrlState({ view: "plan", class: "", subject: "", term: "", tab: "chapters", section: "", level: "", only: "", q: "" });
  const view = state.view === "progress" ? "progress" : "plan";
  const tab = state.tab === "progress" ? "progress" : "chapters";
  const options = useSyllabusOptions(year.yearId);

  const exportPlan = async () => {
    const classes = options.data?.classes ?? [];
    try {
      const all = await Promise.all(classes.flatMap((c) => c.subjects.filter((s) => s.chapters).map(async (s) => ({ c, s, data: await academicsSyllabusService.getSyllabus(c.id, s.id, year.yearId) }))));
      const rows = all.flatMap(({ c, s, data }) => (data?.chapters ?? []).map((ch) => [c.name, s.name, ch.unitNo, ch.unit, ch.number, ch.title, ch.topics.join("; "), ch.periodsPlanned, data?.terms[ch.term]?.name ?? "", ch.targetMonth, ch.weightagePercent]));
      await downloadTable({ filename: `syllabus-${year.name}`, sheet: "Syllabus", headers: ["Class", "Subject", "Unit no.", "Unit", "Chapter no.", "Chapter", "Topics", "Periods", "Term", "Finish by", "Weightage %"], rows }, "excel");
    } catch {
      toast.error("Couldn't create the file. Try again.");
    }
  };

  const exportProgress = async () => {
    try {
      const m = await academicsSyllabusService.getMatrix(year.yearId);
      if (!m) return;
      const section = new Map(m.sections.map((s) => [s.id, s.title]));
      const subject = new Map(m.subjects.map((s) => [s.id, s.name]));
      const rows = m.cells.map((c) => [section.get(c.sectionId) ?? c.sectionId, subject.get(c.subjectId) ?? c.subjectId, c.actual, c.expected, SYLLABUS_STATE_LABEL[c.state]]);
      await downloadTable({ filename: `syllabus-progress-${year.name}`, sheet: "Progress", headers: ["Section", "Subject", "Covered %", "Expected %", "Status"], rows }, "excel");
    } catch {
      toast.error("Couldn't create the file. Try again.");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        breadcrumbs={[{ label: "Academics" }, { label: "Syllabus" }]}
        title="Syllabus"
        description={`Plan each subject's chapters and see how far every section has got${year.name ? ` in ${year.name}` : ""}.`}
        actions={
          <>
            <YearSelect year={year} />
            <Dropdown
              items={[
                { value: "plan", label: "Chapters of every subject" },
                { value: "progress", label: "Progress of every section" },
              ]}
              onSelect={(v) => void (v === "plan" ? exportPlan() : exportProgress())}
              trigger={
                <Button variant="outline" size="lg" shape="pill" disabled={!options.data}>
                  <Download aria-hidden /> Export
                </Button>
              }
            />
          </>
        }
      />
      <ReadOnlyNotice year={year} />
      <Kpis yearId={year.yearId} onBehind={() => update({ view: "progress", only: "behind" })} />
      <SegmentedControl
        options={[
          { value: "plan", label: "Plan by class", icon: BookOpenCheck },
          { value: "progress", label: "School progress", icon: Grid3x3 },
        ]}
        value={view}
        onChange={(v) => update({ view: v })}
        size="md"
        variant="surface"
        ariaLabel="View"
      />
      {view === "plan" ? (
        <SyllabusWorkspace yearId={year.yearId} readOnly={year.readOnly} classId={state.class} subjectId={state.subject} term={state.term} tab={tab} section={state.section} onChange={update} />
      ) : (
        <SchoolProgress
          yearId={year.yearId}
          level={state.level}
          only={state.only}
          q={state.q}
          onChange={update}
          onOpen={(classId, subjectId, section) => update({ view: "plan", class: classId, subject: subjectId, section, tab: "progress" }, { push: true })}
        />
      )}
    </div>
  );
}
