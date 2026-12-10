/**
 * Classes × subjects. Each cell reads "periods · full marks". One cell is in
 * the tab order; arrows move between cells, Enter opens the editor.
 */
import { useRef, useState, type KeyboardEvent } from "react";
import { Plus } from "lucide-react";
import { Link } from "react-router-dom";

import { cellText, inputOfEntry, newEntry } from "@/components/academics/curriculum";
import type { CellTarget } from "@/components/academics/CurriculumDialogs";
import { SubjectDot } from "@/components/academics/shared";
import { useFormat } from "@/hooks/useFormat";
import { sectionPeriods } from "@/lib/academics/validate";
import { subjectSurface } from "@/lib/timetable/subjectColors";
import { cn } from "@/lib/utils";
import type { CurriculumEntry, OptionalGroup, Subject } from "@/types/academics";

export interface GridRow {
  id: string;
  label: string;
  classId: string;
  streamId: string | null;
  level: number;
}

export function CurriculumGrid({
  rows,
  subjects,
  entries,
  groups,
  slotsPerWeek,
  canEdit,
  onOpen,
}: {
  rows: GridRow[];
  subjects: Subject[];
  entries: CurriculumEntry[];
  groups: OptionalGroup[];
  slotsPerWeek: number;
  canEdit: boolean;
  onOpen: (target: CellTarget) => void;
}) {
  const format = useFormat();
  const [focus, setFocus] = useState({ r: 0, c: 0 });
  const table = useRef<HTMLTableElement>(null);
  const at = { r: Math.min(focus.r, rows.length - 1), c: Math.min(focus.c, subjects.length - 1) };

  const entryOf = (row: GridRow, subjectId: string) => entries.find((e) => e.classId === row.classId && e.subjectId === subjectId && (e.streamId === null || e.streamId === row.streamId)) ?? null;

  const move = (event: KeyboardEvent, r: number, c: number) => {
    const step: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    let next: [number, number] | null = step[event.key] ? [r + step[event.key][0], c + step[event.key][1]] : null;
    if (event.key === "Home") next = [r, 0];
    if (event.key === "End") next = [r, subjects.length - 1];
    if (!next) return;
    event.preventDefault();
    const [nr, nc] = [Math.max(0, Math.min(rows.length - 1, next[0])), Math.max(0, Math.min(subjects.length - 1, next[1]))];
    setFocus({ r: nr, c: nc });
    table.current?.querySelector<HTMLElement>(`[data-cell="${nr}:${nc}"]`)?.focus();
  };

  const column = subjects.map((s) => rows.reduce((n, row) => n + (entryOf(row, s.id)?.periodsPerWeek ?? 0), 0));

  return (
    <div className="max-h-[70vh] overflow-auto rounded-tile border border-border">
      <table ref={table} role="grid" aria-label="Curriculum: periods a week and full marks by class and subject" className="w-max min-w-full border-separate border-spacing-0 text-sm">
        <thead>
          <tr>
            <th scope="col" className="sticky left-0 top-0 z-30 border-b border-r border-border bg-surface-muted px-3 py-2 text-left text-xs font-medium text-fg-muted">
              Class
            </th>
            {subjects.map((s) => (
              <th key={s.id} scope="col" className="sticky top-0 z-20 border-b border-border bg-surface-muted px-2 py-2 text-xs font-medium text-fg">
                <span className="flex items-center justify-center gap-1.5 whitespace-nowrap">
                  <SubjectDot colorIndex={s.colorIndex} />
                  {s.shortName}
                </span>
              </th>
            ))}
            <th scope="col" className="sticky top-0 z-20 border-b border-l border-border bg-surface-muted px-3 py-2 text-right text-xs font-medium text-fg-muted">
              Periods
            </th>
            <th scope="col" className="sticky top-0 z-20 border-b border-border bg-surface-muted px-3 py-2 text-right text-xs font-medium text-fg-muted">
              Marks
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => {
            const mine = entries.filter((e) => e.classId === row.classId && (e.streamId === null || e.streamId === row.streamId));
            const periods = sectionPeriods(mine, groups);
            // One subject of each optional group counts towards a student's total.
            const marks = mine.filter((e) => !e.optionalGroupId || groups.find((g) => g.id === e.optionalGroupId)?.primarySubjectId === e.subjectId).reduce((n, e) => n + e.theoryFM + e.practicalFM, 0);
            return (
              <tr key={row.id}>
                <th scope="row" className="sticky left-0 z-10 whitespace-nowrap border-b border-r border-border bg-card px-3 py-1.5 text-left font-medium text-fg">
                  <Link to={`/academics/classes/${row.classId}?tab=curriculum`} className="hover:text-primary" tabIndex={-1}>
                    {row.label}
                  </Link>
                </th>
                {subjects.map((s, c) => {
                  const entry = entryOf(row, s.id);
                  const tab = at.r === r && at.c === c ? 0 : -1;
                  const label = entry
                    ? `${row.label}, ${s.name}: ${entry.periodsPerWeek} periods a week, ${entry.theoryFM + entry.practicalFM} full marks${entry.optionalGroupId ? ", optional" : ""}`
                    : `${row.label}, ${s.name}: not taught${canEdit ? ". Add" : ""}`;
                  return (
                    <td key={s.id} role="gridcell" className="border-b border-border p-1 text-center">
                      <button
                        type="button"
                        data-cell={`${r}:${c}`}
                        tabIndex={tab}
                        aria-label={label}
                        aria-disabled={!canEdit || undefined}
                        onFocus={() => setFocus({ r, c })}
                        onKeyDown={(e) => move(e, r, c)}
                        onClick={(e) => {
                          if (!canEdit) return;
                          onOpen({ anchor: e.currentTarget, value: entry ? inputOfEntry(entry) : newEntry(row.classId, row.streamId, s, row.level), isNew: !entry, className: row.label, level: row.level });
                        }}
                        className={cn(
                          "group h-9 w-full min-w-[5.5rem] rounded-control px-2 text-xs font-semibold tabular transition-transform duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                          entry ? subjectSurface(s.colorIndex) : "border border-dashed border-transparent text-fg-muted hover:border-border",
                          entry?.optionalGroupId && "border border-dashed border-current",
                          canEdit ? "hover:-translate-y-px" : "cursor-default",
                        )}
                      >
                        {entry ? cellText(entry) : canEdit ? <Plus className="mx-auto h-3.5 w-3.5 opacity-40 group-hover:opacity-100" aria-hidden /> : "—"}
                      </button>
                    </td>
                  );
                })}
                <td className={cn("whitespace-nowrap border-b border-l border-border px-3 text-right tabular", periods > slotsPerWeek ? "font-semibold text-danger" : "text-fg")}>
                  {format.number(periods)} / {format.number(slotsPerWeek)}
                  {periods > slotsPerWeek && <span className="sr-only"> over the bell schedule</span>}
                </td>
                <td className="border-b border-border px-3 text-right font-semibold tabular text-fg">{format.number(marks)}</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" className="sticky bottom-0 left-0 z-30 border-r border-t border-border bg-surface-muted px-3 py-2 text-left text-xs font-medium text-fg-muted">
              Periods a week
            </th>
            {column.map((n, i) => (
              <td key={subjects[i].id} className="sticky bottom-0 z-20 border-t border-border bg-surface-muted px-2 py-2 text-center text-xs font-semibold tabular text-fg">
                {format.number(n)}
              </td>
            ))}
            <td colSpan={2} className="sticky bottom-0 z-20 border-l border-t border-border bg-surface-muted" />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
