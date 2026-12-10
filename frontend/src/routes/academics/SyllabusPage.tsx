import { AnimatePresence, motion } from "framer-motion";

import { ReadOnlyNotice, YearSelect } from "@/components/academics/shared";
import { useAcademicYear, useMay } from "@/components/academics/state";
import { ChaptersTab, ProgressTab, SyllabusOverview } from "@/components/academics/SyllabusTabs";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { FilterBar, type FilterDef } from "@/components/ui/FilterBar";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { useSyllabus, useSyllabusOptions } from "@/hooks/academics";
import { useUrlState } from "@/hooks/useUrlState";
import { panelSwap } from "@/lib/motion";

/** Academics › Syllabus. Filters are in ?class=&stream=&subject=&term=&tab=. */
export function SyllabusPage() {
  const year = useAcademicYear();
  const may = useMay(year.readOnly);
  const [state, update] = useUrlState({ class: "", stream: "", subject: "", term: "", tab: "chapters", section: "" });
  const options = useSyllabusOptions(year.yearId);

  const cls = options.data?.classes.find((c) => c.id === state.class);
  const stream = cls?.streams.find((s) => s.id === state.stream);
  const subjects = (cls?.subjects ?? []).filter((s) => !stream || s.streamIds.some((id) => id === null || id === stream.id));
  const subject = subjects.find((s) => s.id === state.subject);
  const term = state.term === "" ? null : Number(state.term);
  const tab = state.tab === "progress" ? "progress" : "chapters";
  const syllabus = useSyllabus(cls?.id ?? "", subject?.id ?? "", year.yearId);

  const filters: FilterDef[] = [
    { key: "class", label: "Class", value: cls?.id ?? "", allLabel: "All classes", options: (options.data?.classes ?? []).map((c) => ({ value: c.id, label: c.name })), onChange: (v) => update({ class: v, stream: "", subject: "", section: "" }) },
    ...(cls && cls.streams.length > 1 ? [{ key: "stream", label: "Stream", value: stream?.id ?? "", options: cls.streams.map((s) => ({ value: s.id, label: s.name })), onChange: (v: string) => update({ stream: v, subject: "", section: "" }) }] : []),
    ...(cls ? [{ key: "subject", label: "Subject", value: subject?.id ?? "", options: subjects.map((s) => ({ value: s.id, label: s.name })), onChange: (v: string) => update({ subject: v, section: "" }) }] : []),
    { key: "term", label: "Term", value: state.term, options: (options.data?.terms ?? []).map((t) => ({ value: String(t.index), label: t.name })), onChange: (v) => update({ term: v }) },
  ];

  if (options.isError) return <ErrorState onRetry={() => void options.refetch()} />;

  return (
    <div className="space-y-5">
      <PageHeader title="Syllabus" description={`Chapters and how far each section has got${year.name ? `, ${year.name}` : ""}.`} actions={<YearSelect year={year} />} />
      <ReadOnlyNotice year={year} />
      <FilterBar filters={filters} onClearAll={() => update({ class: "", stream: "", subject: "", term: "", section: "" })} />

      {!options.data ? (
        <Skeleton className="h-96 w-full rounded-card" />
      ) : !cls || !subject ? (
        <SyllabusOverview yearId={year.yearId} classId={cls?.id ?? ""} term={term} onOpen={(classId, subjectId, section) => update({ class: classId, stream: "", subject: subjectId, section, tab: "progress" })} />
      ) : (
        <>
          <SegmentedControl
            options={[
              { value: "chapters", label: "Chapters" },
              { value: "progress", label: "Progress" },
            ]}
            value={tab}
            onChange={(v) => update({ tab: v })}
            variant="pills"
            size="lg"
            ariaLabel="Syllabus views"
          />
          {syllabus.data === undefined ? (
            <Skeleton className="h-96 w-full rounded-card" />
          ) : syllabus.data === null ? (
            <Card className="p-card">
              <EmptyState title="Couldn't load this syllabus" compact />
            </Card>
          ) : (
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={`${tab}-${cls.id}-${subject.id}`} variants={panelSwap} initial="hidden" animate="show" exit="exit">
                {tab === "chapters" ? (
                  <ChaptersTab classId={cls.id} subjectId={subject.id} data={syllabus.data} term={term} canEdit={may("academics.syllabus.edit")} />
                ) : (
                  <ProgressTab subjectId={subject.id} data={syllabus.data} term={term} canRemind={may("academics.syllabus.edit")} initialSection={state.section} />
                )}
              </motion.div>
            </AnimatePresence>
          )}
        </>
      )}
    </div>
  );
}
