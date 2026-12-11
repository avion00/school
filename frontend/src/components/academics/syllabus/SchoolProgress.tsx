/** Syllabus › School progress: every section × subject, compared with the plan for today. */
import { useMemo } from "react";

import { subjectPhoto } from "@/components/academics/subjects/subjectMeta";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { FilterBar, SearchField } from "@/components/ui/FilterBar";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { useSyllabusMatrix, useSyllabusOptions } from "@/hooks/academics";
import { useFormat } from "@/hooks/useFormat";
import { LEVEL_GROUPS, levelGroupOf } from "@/lib/academics/levels";
import { SYLLABUS_STATE_LABEL } from "@/lib/academics/syllabus";
import { cn } from "@/lib/utils";
import type { SyllabusState } from "@/types/academics";

const CELL: Record<SyllabusState, { box: string; text: string; bar: string }> = {
  "on-track": { box: "bg-success-soft/60 hover:bg-success-soft", text: "text-success", bar: "bg-success" },
  ahead: { box: "bg-info-soft/60 hover:bg-info-soft", text: "text-info", bar: "bg-info" },
  behind: { box: "bg-warning-soft/70 hover:bg-warning-soft", text: "text-warning", bar: "bg-warning" },
};

export function SchoolProgress({
  yearId,
  level,
  only,
  q,
  onChange,
  onOpen,
}: {
  yearId?: string;
  level: string;
  only: string;
  q: string;
  onChange: (patch: Partial<Record<"level" | "only" | "q", string>>) => void;
  onOpen: (classId: string, subjectId: string, sectionId: string) => void;
}) {
  const format = useFormat();
  const matrix = useSyllabusMatrix(yearId);
  const options = useSyllabusOptions(yearId);
  const levelOf = useMemo(() => new Map((options.data?.classes ?? []).map((c) => [c.id, levelGroupOf(c.level)])), [options.data]);

  if (matrix.isError) return <ErrorState onRetry={() => void matrix.refetch()} />;
  if (!matrix.data || !options.data) return <Skeleton className="h-[30rem] w-full rounded-card" />;
  const data = matrix.data;
  const groups = LEVEL_GROUPS.filter((g) => data.sections.some((s) => levelOf.get(s.classId) === g.id));
  const needle = q.trim().toLowerCase();
  const sections = data.sections.filter((s) => {
    if (level && levelOf.get(s.classId) !== level) return false;
    if (needle && !s.title.toLowerCase().includes(needle)) return false;
    if (only === "behind" && !data.cells.some((c) => c.sectionId === s.id && c.state === "behind")) return false;
    return true;
  });
  const ids = new Set(sections.map((s) => s.id));
  const cells = data.cells.filter((c) => ids.has(c.sectionId));
  const subjects = data.subjects.filter((s) => cells.some((c) => c.subjectId === s.id));
  const cellOf = new Map(cells.map((c) => [`${c.sectionId}|${c.subjectId}`, c]));
  const fullName = new Map(options.data.classes.flatMap((c) => c.subjects.map((s) => [s.id, s] as const)));

  return (
    <Card bodyClassName="p-0">
      <div className="border-b border-border p-4">
        <FilterBar
          leading={
            <div className="flex flex-wrap items-center gap-2">
              <SearchField value={q} onChange={(v) => onChange({ q: v })} placeholder="Find a section…" label="Find a section" className="w-full sm:w-64" />
              <SegmentedControl
                options={[{ value: "", label: "All" }, ...groups.map((g) => ({ value: g.id, label: g.short.replace(/^(Basic|Secondary)\s*/, ""), srLabel: g.label }))]}
                value={level}
                onChange={(v) => onChange({ level: v })}
                variant="pills"
                size="lg"
                ariaLabel="Level"
              />
              <SegmentedControl
                options={[
                  { value: "", label: "Every section" },
                  { value: "behind", label: "Behind only" },
                ]}
                value={only}
                onChange={(v) => onChange({ only: v })}
                variant="pills"
                size="lg"
                ariaLabel="Show"
              />
            </div>
          }
          filters={[]}
          onClearAll={() => onChange({ level: "", only: "", q: "" })}
        />
      </div>
      {!cells.length ? (
        <EmptyState title={data.cells.length ? "No sections match" : "No syllabus yet"} description={data.cells.length ? "Clear a filter to see more." : "Plan a subject's chapters to start tracking progress."} compact className="py-12" />
      ) : (
        <div className="scrollbar-auto overflow-x-auto">
          <table className="w-full border-separate border-spacing-0 text-sm">
            <caption className="sr-only">Syllabus progress by section and subject. Choose a cell to open it.</caption>
            <thead>
              <tr>
                <th scope="col" className="sticky left-0 z-10 border-b border-border bg-card px-4 py-3 text-left text-xs font-medium text-fg-muted">
                  Section
                </th>
                {subjects.map((s) => {
                  const full = fullName.get(s.id);
                  return (
                    <th key={s.id} scope="col" className="border-b border-border px-1.5 py-3 text-center text-xs font-medium text-fg-muted">
                      <span className="flex flex-col items-center gap-1.5">
                        <img src={subjectPhoto({ name: full?.name ?? s.name, code: s.name })} alt="" loading="lazy" className="h-7 w-7 rounded-control object-cover" draggable={false} />
                        <span title={full?.name}>{s.name}</span>
                      </span>
                    </th>
                  );
                })}
                <th scope="col" className="border-b border-border px-4 py-3 text-right text-xs font-medium text-fg-muted">
                  Average
                </th>
              </tr>
            </thead>
            <tbody>
              {sections.map((section) => {
                const mine = cells.filter((c) => c.sectionId === section.id);
                const avg = mine.length ? Math.round(mine.reduce((n, c) => n + c.actual, 0) / mine.length) : 0;
                const late = mine.filter((c) => c.state === "behind").length;
                return (
                  <tr key={section.id} className="group">
                    <th scope="row" className="sticky left-0 z-10 whitespace-nowrap border-b border-border bg-card px-4 py-2 text-left font-medium text-fg group-hover:bg-surface-muted/40">
                      {section.title}
                      {late > 0 && <span className="ml-2 text-xs font-normal text-warning">{format.number(late)} behind</span>}
                    </th>
                    {subjects.map((s) => {
                      const c = cellOf.get(`${section.id}|${s.id}`);
                      if (!c)
                        return (
                          <td key={s.id} className="border-b border-border px-1.5 py-2 text-center text-fg-subtle">
                            <span className="sr-only">No chapters</span>–
                          </td>
                        );
                      const tone = CELL[c.state];
                      return (
                        <td key={s.id} className="border-b border-border px-1.5 py-2">
                          <button
                            type="button"
                            onClick={() => onOpen(section.classId, s.id, section.id)}
                            title={`${format.percent(c.expected, 0)} expected today`}
                            aria-label={`${section.title}, ${fullName.get(s.id)?.name ?? s.name}: ${format.percent(c.actual, 0)} covered, ${format.percent(c.expected, 0)} expected, ${SYLLABUS_STATE_LABEL[c.state]}`}
                            className={cn("mx-auto block w-16 rounded-control px-2 py-1.5 text-center transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60", tone.box)}
                          >
                            <span className={cn("block text-xs font-semibold tabular", tone.text)}>{format.percent(c.actual, 0)}</span>
                            <span className="mt-1 block h-0.5 overflow-hidden rounded-pill bg-surface/80" aria-hidden>
                              <span className={cn("block h-full rounded-pill", tone.bar)} style={{ width: `${Math.min(100, c.actual)}%` }} />
                            </span>
                          </button>
                        </td>
                      );
                    })}
                    <td className="border-b border-border px-4 py-2 text-right text-sm font-semibold tabular text-fg">{format.percent(avg, 0)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-4 border-t border-border px-4 py-3 text-xs text-fg-muted">
        {(["on-track", "ahead", "behind"] as const).map((s) => (
          <span key={s} className="flex items-center gap-1.5">
            <span className={cn("h-2.5 w-2.5 rounded-pill", CELL[s].bar)} aria-hidden />
            {SYLLABUS_STATE_LABEL[s]}
          </span>
        ))}
        <span className="ml-auto">Compared with where the plan expects each section to be today.</span>
      </div>
    </Card>
  );
}
