import { PrintSheet } from "@/components/print/PrintSheet";
import { LetterheadFooter, Letterhead } from "@/components/reports/Letterhead";
import { useSchoolDocumentProfile } from "@/hooks/useSchoolDocumentProfile";
import { useFormat } from "@/hooks/useFormat";
import { formatTime } from "@/lib/attendance";
import { isoDay } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { subjectDot, subjectSurface } from "@/lib/timetable/subjectColors";
import { schoolProfileNow } from "@/services/schoolProfileService";
import type { Slot, SubjectInfo } from "@/types/timetable";

export type PrintCell =
  | { kind: "lesson"; title: string; detail?: string; meta?: string; colorIndex: number; tag?: string }
  | { kind: "free" }
  | { kind: "none" };

export interface PrintRow {
  label: string;
  sub?: string;
  /** Whole day greyed out ("On leave"). */
  blocked?: string;
  cells: Record<string, PrintCell>;
}

/**
 * A4-landscape weekly timetable for print / "Save as PDF": letterhead, title
 * with key figures, a fixed-width grid (periods with times across, days down,
 * breaks as narrow bands) and a subject key. Shared by the Class and Teacher
 * Timetable pages; mount it while `usePrint` reports `printing`.
 */
export function TimetablePrintSheet({
  title,
  subtitle,
  stats,
  slots,
  rows,
  subjects,
  note,
  eyebrow = "Weekly timetable",
  rowHeader = "Day",
  compact = false,
}: {
  eyebrow?: string;
  rowHeader?: string;
  /** Many rows (master view): one-line cells, shorter rows. */
  compact?: boolean;
  title: string;
  subtitle?: string;
  stats?: { label: string; value: string | number }[];
  /** Every slot of the day in order (class periods and breaks). */
  slots: Slot[];
  rows: PrintRow[];
  subjects?: SubjectInfo[];
  note?: string;
}) {
  const profile = useSchoolDocumentProfile().data ?? schoolProfileNow();
  const format = useFormat();
  const ordered = [...slots].sort((a, b) => a.order - b.order).filter((s) => s.type !== "assembly");
  // Leading/trailing breaks add nothing on paper.
  while (ordered.length && ordered[0].type !== "class") ordered.shift();
  while (ordered.length && ordered[ordered.length - 1].type !== "class") ordered.pop();
  const classSlots = ordered.filter((s) => s.type === "class");
  const breakWidth = "7mm";
  const dayWidth = compact ? "34mm" : "24mm";

  return (
    <PrintSheet title={title}>
      <div className="print-landscape text-fg">
        <Letterhead profile={profile} layout="stacked" />

        <div className="mt-3 flex items-end justify-between gap-6 border-b border-border pb-3">
          <div className="min-w-0">
            <p className="text-2xs font-semibold uppercase tracking-wider text-fg-muted">{eyebrow}</p>
            <h1 className="mt-0.5 text-xl font-semibold leading-tight">{title}</h1>
            {subtitle && <p className="mt-0.5 text-xs text-fg-muted">{subtitle}</p>}
          </div>
          {stats && stats.length > 0 && (
            <dl className="flex shrink-0 overflow-hidden rounded-lg border border-border">
              {stats.map((s, i) => (
                <div key={s.label} className={cn("px-3.5 py-1.5", i > 0 && "border-l border-border")}>
                  <dt className="text-2xs text-fg-muted">{s.label}</dt>
                  <dd className="text-sm font-semibold tabular">{s.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        <table className="mt-3 w-full table-fixed border-separate border-spacing-0 overflow-hidden rounded-lg border border-border text-[9.5px] leading-snug">
          <colgroup>
            <col style={{ width: dayWidth }} />
            {ordered.map((s) => (
              <col key={s.id} style={s.type === "class" ? undefined : { width: breakWidth }} />
            ))}
          </colgroup>
          <thead>
            <tr className="bg-surface-muted">
              <th scope="col" className="border-b border-border px-2 py-1.5 text-left text-2xs font-semibold uppercase tracking-wider text-fg-muted">
                {rowHeader}
              </th>
              {ordered.map((s) =>
                s.type === "class" ? (
                  <th key={s.id} scope="col" className="border-b border-l border-border px-1.5 py-1.5 text-left">
                    <span className="block text-xs font-semibold">P{classSlots.indexOf(s) + 1}</span>
                    <span className="block whitespace-nowrap text-[8.5px] font-normal text-fg-muted tabular">
                      {formatTime(s.start)} – {formatTime(s.end)}
                    </span>
                  </th>
                ) : (
                  <th key={s.id} scope="col" className="border-b border-l border-border bg-surface-muted p-0">
                    <span className="sr-only">{s.name}</span>
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, ri) => {
              const last = ri === rows.length - 1;
              const edge = !last && "border-b border-border";
              return (
                <tr key={`${ri}-${r.label}`} className="break-inside-avoid">
                  <th scope="row" className={cn("px-2 py-1 text-left align-middle", edge)}>
                    <span className="block text-xs font-semibold">{r.label}</span>
                    {r.sub && <span className="block text-[8.5px] font-normal text-fg-muted">{r.sub}</span>}
                  </th>
                  {r.blocked ? (
                    <td colSpan={ordered.length} className={cn("border-l border-border bg-hatch px-3 py-3 text-center text-xs font-medium text-fg-muted", edge)}>
                      {r.blocked}
                    </td>
                  ) : (
                    ordered.map((s) => {
                      if (s.type !== "class") {
                        // One band per break, labelled once down the middle row.
                        return (
                          <td key={s.id} className={cn("border-l border-border bg-surface-muted p-0 text-center align-middle", edge)}>
                            {ri === Math.floor((rows.length - 1) / 2) && (
                              <span className="inline-block whitespace-nowrap text-[8px] font-semibold uppercase tracking-wider text-fg-muted [writing-mode:vertical-rl] rotate-180">
                                {s.name}
                              </span>
                            )}
                          </td>
                        );
                      }
                      const c = r.cells[s.id] ?? { kind: "none" };
                      return (
                        <td key={s.id} className={cn(compact ? "h-[8mm]" : "h-[15mm]", "border-l border-border p-[3px] align-top", edge)}>
                          {c.kind === "lesson" && compact ? (
                            <div className={cn("flex h-full items-center gap-1 truncate rounded-[4px] px-1.5", subjectSurface(c.colorIndex))}>
                              <span className="truncate font-semibold">{c.title}</span>
                              {c.detail && <span className="shrink-0 opacity-80">{c.detail}</span>}
                              {c.tag && <span className="ml-auto shrink-0 text-[7.5px] font-semibold uppercase">{c.tag}</span>}
                            </div>
                          ) : c.kind === "lesson" ? (
                            <div className={cn("flex h-full flex-col rounded-[5px] px-1.5 py-1", subjectSurface(c.colorIndex))}>
                              <span className="truncate font-semibold">{c.title}</span>
                              {c.detail && <span className="truncate opacity-90">{c.detail}</span>}
                              {(c.meta || c.tag) && (
                                <span className="mt-auto flex items-center justify-between gap-1 text-[8px] opacity-75">
                                  <span className="truncate">{c.meta}</span>
                                  {c.tag && <span className="shrink-0 rounded-sm border border-current px-1 font-semibold uppercase">{c.tag}</span>}
                                </span>
                              )}
                            </div>
                          ) : c.kind === "free" ? (
                            <div className="flex h-full items-center justify-center rounded-[5px] border border-dashed border-border text-[8.5px] text-fg-muted">{compact ? "" : "Free"}</div>
                          ) : (
                            <div className="flex h-full items-center justify-center text-fg-muted">—</div>
                          )}
                        </td>
                      );
                    })
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>

        <div className="mt-3 flex items-start justify-between gap-6">
          {subjects && subjects.length > 0 ? (
            <ul className="flex flex-wrap gap-x-3.5 gap-y-1 text-[8.5px] text-fg-muted" aria-label="Subjects">
              {subjects.map((s) => (
                <li key={s.id} className="flex items-center gap-1">
                  <span aria-hidden className={cn("h-2 w-2 rounded-pill", subjectDot(s.colorIndex))} />
                  {s.name}
                </li>
              ))}
            </ul>
          ) : (
            <span />
          )}
          <p className="shrink-0 text-[8.5px] text-fg-muted">
            {note ? `${note} · ` : ""}Printed {format.date(isoDay(new Date()))}
          </p>
        </div>

        <div className="mt-8 flex justify-end">
          <div className="w-48 border-t border-fg-muted pt-1 text-center text-2xs text-fg-muted">Principal</div>
        </div>
        <LetterheadFooter profile={profile} className="mt-4" />
      </div>
    </PrintSheet>
  );
}
