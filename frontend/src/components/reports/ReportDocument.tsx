/**
 * A report as A4 pages: letterhead, summary, table (totals on the last page),
 * signature lines and the trust line. The preview and the printout use it, so
 * what is seen is what prints.
 */
import { memo, type KeyboardEvent, type ReactNode } from "react";

import { PrintSheet } from "@/components/print/PrintSheet";
import { PersonAvatar } from "@/components/ui/avatar";
import { StatusChip } from "@/components/ui/StatusChip";
import { formatMoney, formatPercent } from "@/lib/format";
import { pagesOf } from "@/lib/reports/runner";
import { cn } from "@/lib/utils";
import type { ReportColumn, ReportProfile, ReportResult, ReportRow, SchoolDocumentProfile } from "@/types/reports";

import { Letterhead } from "./Letterhead";
import { formatCell, formatStamp, isNumericColumn } from "./meta";

const CHIP_COLUMNS = new Set(["result", "status", "decision", "group"]);
/** Day-by-day registers have a column per school day; they are set tighter. */
const isDense = (columns: ReportColumn[]) => columns.length > 16;

export function ReportTable({
  result,
  rows,
  totals,
  onRowClick,
}: {
  result: ReportResult;
  rows: ReportRow[];
  /** Show the totals row (the last page). */
  totals: boolean;
  onRowClick?: (row: ReportRow) => void;
}) {
  const { columns } = result;
  const dense = isDense(columns);
  // The first label column stays in view when the table scrolls sideways.
  const sticky = Math.max(0, columns.findIndex((c) => c.total === "label"));
  const cellClass = (i: number, c: ReportColumn) =>
    cn(
      "border-b border-r border-border/70 last:border-r-0",
      // Tighter on paper, so a page of rows stays on one sheet.
      dense ? "px-1 py-1 print:py-0" : "px-2 py-1.5 print:px-1.5 print:py-0",
      isNumericColumn(c.type) || c.type === "status" || c.type === "text" && i !== sticky ? "text-center" : "text-left",
      i === sticky && "sticky left-0 z-[1] bg-surface text-left print:static",
    );
  const onKey = (row: ReportRow) => (e: KeyboardEvent) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    onRowClick?.(row);
  };
  return (
    <table className={cn("w-full border-separate border-spacing-0 rounded-control border border-border tabular text-fg print:text-2xs", dense ? "text-2xs" : "text-xs")}>
      <caption className="sr-only">
        {result.title}. {result.filterLine}
      </caption>
      <thead>
        <tr>
          {columns.map((c, i) => (
            <th key={c.key} scope="col" className={cn(cellClass(i, c), "bg-primary-soft font-semibold", i === sticky && "bg-primary-soft", !dense && "whitespace-nowrap")}>
              {c.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr
            key={row.id}
            className={cn("break-inside-avoid", onRowClick && row.to && "group cursor-pointer focus-visible:outline-none")}
            tabIndex={onRowClick && row.to ? 0 : undefined}
            onClick={onRowClick && row.to ? () => onRowClick(row) : undefined}
            onKeyDown={onRowClick && row.to ? onKey(row) : undefined}
          >
            {columns.map((c, i) => {
              const tone = row.tones?.[c.key];
              const text = formatCell(row.cells[c.key], c.type);
              return (
                <td key={c.key} className={cn(cellClass(i, c), "group-hover:bg-surface-muted group-focus-visible:bg-primary-soft")}>
                  {tone && CHIP_COLUMNS.has(c.key) ? (
                    <StatusChip tone={tone} className="print:h-auto print:py-0">
                      {text}
                    </StatusChip>
                  ) : tone ? (
                    // The marker keeps a flagged figure readable without colour.
                    <span className={cn("inline-block rounded-control px-1.5 font-semibold", TONE_CELL[tone])}>
                      {text}
                      {!dense && tone === "danger" && <span className="sr-only"> (needs attention)</span>}
                      {!dense && tone === "danger" && <span aria-hidden>*</span>}
                    </span>
                  ) : (
                    text
                  )}
                </td>
              );
            })}
          </tr>
        ))}
        {totals && result.totals && (
          <tr className="font-semibold">
            {columns.map((c, i) => (
              <td key={c.key} className={cn(cellClass(i, c), "border-b-0")}>
                {result.totals![c.key] === null || result.totals![c.key] === undefined ? (c.total === "label" ? "" : "–") : formatCell(result.totals![c.key], c.type)}
              </td>
            ))}
          </tr>
        )}
      </tbody>
    </table>
  );
}

const TONE_CELL = {
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
  info: "bg-info-soft text-info",
  neutral: "bg-surface-muted text-fg-muted",
  brand: "bg-primary-soft text-primary",
  violet: "bg-accent-violet-soft text-accent-violet",
  orange: "bg-accent-orange-soft text-accent-orange",
} as const;

export const ReportPageSheet = memo(function ReportPageSheet({
  result,
  profile,
  page,
  pages,
  onRowClick,
}: {
  result: ReportResult;
  profile: SchoolDocumentProfile;
  page: number;
  pages: ReportRow[][];
  onRowClick?: (row: ReportRow) => void;
}) {
  const last = page === pages.length - 1;
  if (result.profile) return <ProfileSheet result={result} person={result.profile} profile={profile} />;
  return (
    <div className="space-y-4 print:space-y-2">
      <Letterhead profile={profile} layout="stacked" title={result.title} subtitle={result.subtitle} aside={<DocDate iso={result.generatedAt} />} />
      {result.rows.length ? (
        <ReportTable result={result} rows={pages[page] ?? []} totals={last} onRowClick={onRowClick} />
      ) : (
        <p className="py-10 text-center text-sm text-fg-muted">No records for these choices.</p>
      )}
      {last && <Signatures result={result} profile={profile} />}
      <p className="flex flex-wrap justify-between gap-2 pt-2 text-2xs text-fg-muted">
        <span>
          Generated {formatStamp(result.generatedAt)}
          {result.filterLine && ` · ${result.filterLine}`} · From: {result.source}
        </span>
        <span>
          Page {page + 1} of {pages.length}
        </span>
      </p>
    </div>
  );
});

function DocDate({ iso }: { iso: string }) {
  return (
    <p className="whitespace-nowrap">
      <span className="text-fg-muted">Date</span> {formatStamp(iso).split(",")[0]}
    </p>
  );
}

function Signatures({ result, profile }: { result: ReportResult; profile: SchoolDocumentProfile }) {
  if (!result.signatures.length) return null;
  return (
    <div className="flex break-inside-avoid flex-wrap items-end justify-between gap-x-8 gap-y-6 pt-8 text-xs text-fg print:pt-6">
      {result.signatures.map((role) => {
        const name = profile.signatures.find((s) => s.role === role)?.name;
        return (
          <div key={role} className="min-w-32 border-t border-fg/40 pt-1 text-center">
            <p>{role}</p>
            {name && <p className="text-fg-muted">{name}</p>}
          </div>
        );
      })}
      <p>Date: ________</p>
    </div>
  );
}

function SheetSection({ title, aside, children }: { title: string; aside?: string; children: ReactNode }) {
  return (
    <section className="break-inside-avoid space-y-2.5">
      <div className="flex items-baseline justify-between gap-3 border-b border-border pb-1.5">
        <h3 className="text-sm font-semibold text-fg">{title}</h3>
        {aside && <p className="text-2xs text-fg-muted">{aside}</p>}
      </div>
      {children}
    </section>
  );
}

const RESULT_TONE = { pass: "success", fail: "danger", withheld: "warning" } as const;

/** One person's page: who they are, then attendance, results and fees, each in its own block. */
function ProfileSheet({ result, person: p, profile }: { result: ReportResult; person: ReportProfile; profile: SchoolDocumentProfile }) {
  const att = p.attendance;
  const counted = att ? att.present + att.late + att.absent + att.excused : 0;
  const bar = att
    ? [
        { key: "present", label: "Present", value: att.present, className: "bg-success" },
        { key: "late", label: "Late", value: att.late, className: "bg-warning" },
        { key: "excused", label: "On leave", value: att.excused, className: "bg-info" },
        { key: "absent", label: "Absent", value: att.absent, className: "bg-danger" },
      ]
    : [];
  const stats = [
    { label: "Attendance", value: att ? formatPercent(att.pct) : "—" },
    { label: "Latest exam", value: p.exam ? formatPercent(p.exam.percentage) : "—" },
    { label: p.exam?.gpa != null ? "GPA · Grade" : "Grade", value: p.exam ? (p.exam.gpa != null ? `${p.exam.gpa.toFixed(2)} · ${p.exam.grade}` : p.exam.grade) : "—" },
    { label: "Class rank", value: p.exam?.rank ? `${p.exam.rank} of ${p.exam.classSize}` : "—" },
  ];
  return (
    <div className="space-y-5 text-fg print:space-y-4">
      <Letterhead profile={profile} layout="stacked" aside={<DocDate iso={result.generatedAt} />} />

      {/* Who */}
      <div className="flex break-inside-avoid items-center gap-4 rounded-tile bg-primary-soft/60 p-4 print:bg-transparent print:p-0">
        <PersonAvatar name={p.name} src={p.photoUrl} size="xl" className="rounded-tile ring-2 ring-surface" />
        <div className="min-w-0 flex-1">
          <p className="text-2xs font-semibold uppercase tracking-wider text-primary">{result.title}</p>
          <h2 className="truncate text-2xl font-semibold leading-tight">{p.name}</h2>
          <p className="text-sm text-fg-muted">
            {p.line} · {p.idLine}
          </p>
        </div>
      </div>

      <dl className="grid break-inside-avoid grid-cols-4 overflow-hidden rounded-tile border border-border">
        {stats.map((s, i) => (
          <div key={s.label} className={cn("px-3 py-2.5", i > 0 && "border-l border-border")}>
            <dt className="text-2xs text-fg-muted">{s.label}</dt>
            <dd className="text-lg font-semibold tabular">{s.value}</dd>
          </div>
        ))}
      </dl>

      <SheetSection title="Personal details">
        <dl className="grid grid-cols-2 gap-x-8 gap-y-2 text-xs">
          {p.details.map((d) => (
            <div key={d.label} className="flex gap-3 border-b border-dashed border-border/70 pb-1.5">
              <dt className="w-28 shrink-0 text-fg-muted">{d.label}</dt>
              <dd className="min-w-0 font-medium">{d.value}</dd>
            </div>
          ))}
        </dl>
      </SheetSection>

      <SheetSection title="Attendance" aside={att ? `${counted} school days, ${att.period}` : undefined}>
        {att ? (
          <div className="space-y-2">
            <div className="flex h-2.5 overflow-hidden rounded-pill bg-surface-muted print:[print-color-adjust:exact]" role="img" aria-label={`Attended ${formatPercent(att.pct)}`}>
              {bar.map((b) => (b.value ? <span key={b.key} className={b.className} style={{ width: `${(b.value / Math.max(1, counted)) * 100}%` }} /> : null))}
            </div>
            <ul className="flex flex-wrap gap-x-5 gap-y-1 text-xs">
              {bar.map((b) => (
                <li key={b.key} className="flex items-center gap-1.5">
                  <span className={cn("h-2 w-2 rounded-full print:[print-color-adjust:exact]", b.className)} aria-hidden />
                  <span className="text-fg-muted">{b.label}</span>
                  <span className="font-semibold tabular">
                    {b.value} {b.value === 1 ? "day" : "days"}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="text-xs text-fg-muted">No attendance has been taken for this student yet.</p>
        )}
      </SheetSection>

      <SheetSection title={p.exam ? `Results · ${p.exam.name}` : "Results"} aside={p.exam ? `Total ${p.exam.total} / ${p.exam.full}` : undefined}>
        {p.exam ? (
          <table className="w-full border-separate border-spacing-0 overflow-hidden rounded-control border border-border text-xs tabular">
            <thead>
              <tr className="bg-primary-soft text-left">
                <th scope="col" className="px-3 py-2 font-semibold">Subject</th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">Marks</th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">Out of</th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">Percent</th>
                <th scope="col" className="px-3 py-2 text-center font-semibold">Grade</th>
                <th scope="col" className="px-3 py-2 text-center font-semibold">Result</th>
              </tr>
            </thead>
            <tbody>
              {p.exam.subjects.map((x) => (
                <tr key={x.name} className="border-t border-border/70 [&>td]:border-t [&>td]:border-border/70">
                  <td className="px-3 py-1.5 font-medium">{x.name}</td>
                  <td className="px-3 py-1.5 text-right">{x.absent ? "—" : x.marks}</td>
                  <td className="px-3 py-1.5 text-right text-fg-muted">{x.full}</td>
                  <td className="px-3 py-1.5 text-right">{x.absent ? "—" : formatPercent(x.percentage)}</td>
                  <td className="px-3 py-1.5 text-center font-semibold">{x.absent ? "—" : x.grade}</td>
                  <td className="px-3 py-1.5 text-center">
                    <StatusChip tone={x.absent ? "warning" : x.passed ? "success" : "danger"} className="print:h-auto print:py-0">
                      {x.absent ? "Absent" : x.passed ? "Pass" : "Not passed"}
                    </StatusChip>
                  </td>
                </tr>
              ))}
              <tr className="bg-surface-muted/70 font-semibold [&>td]:border-t [&>td]:border-border">
                <td className="px-3 py-2">Overall</td>
                <td className="px-3 py-2 text-right">{p.exam.total}</td>
                <td className="px-3 py-2 text-right text-fg-muted">{p.exam.full}</td>
                <td className="px-3 py-2 text-right">{formatPercent(p.exam.percentage)}</td>
                <td className="px-3 py-2 text-center">{p.exam.grade}</td>
                <td className="px-3 py-2 text-center">
                  <StatusChip tone={RESULT_TONE[p.exam.result]} className="print:h-auto print:py-0">
                    {p.exam.result === "pass" ? "Passed" : p.exam.result === "fail" ? "Not passed" : "Withheld"}
                  </StatusChip>
                </td>
              </tr>
            </tbody>
          </table>
        ) : (
          <p className="text-xs text-fg-muted">No exam result has been published for this student yet.</p>
        )}
      </SheetSection>

      <SheetSection title="Fees">
        <div className="flex items-center justify-between gap-3 rounded-tile border border-border px-4 py-3">
          <div>
            <p className="text-xs text-fg-muted">Amount due</p>
            <p className="text-lg font-semibold tabular">{formatMoney(p.fees.due)}</p>
          </div>
          <StatusChip tone={p.fees.due ? "danger" : "success"} className="print:h-auto print:py-0">
            {p.fees.due ? `${p.fees.lines} ${p.fees.lines === 1 ? "bill" : "bills"} outstanding` : "All fees cleared"}
          </StatusChip>
        </div>
      </SheetSection>

      <Signatures result={result} profile={profile} />
      <p className="pt-2 text-2xs text-fg-muted">
        Generated {formatStamp(result.generatedAt)} · From: {result.source}
      </p>
    </div>
  );
}

/** Everything on paper: each report starts on its own page. Mount while `usePrint` is printing. */
export function ReportPrintSheet({ results, profile }: { results: ReportResult[]; profile: SchoolDocumentProfile }) {
  return (
    <PrintSheet title={results[0]?.title}>
      {results.map((result, r) => {
        const pages = result.profile ? [result.rows] : pagesOf(result);
        return (
          <div key={`${result.reportId}-${r}`} className={cn(result.layout === "landscape" && "print-landscape", r > 0 && "break-before-page")}>
            {pages.map((_, i) => (
              <div key={i} className={cn(i > 0 && "break-before-page")}>
                <ReportPageSheet result={result} profile={profile} page={i} pages={pages} />
              </div>
            ))}
          </div>
        );
      })}
    </PrintSheet>
  );
}
