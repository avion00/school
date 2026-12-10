import { PrintSheet } from "@/components/print/PrintSheet";
import { Letterhead } from "@/components/reports/Letterhead";
import { useSchoolDocumentProfile } from "@/hooks/useSchoolDocumentProfile";
import { schoolProfileNow } from "@/services/schoolProfileService";
import type { TableCell } from "@/lib/exportTable";

/**
 * A clean printable table (A4) for "PDF" exports and registers: school name,
 * title, optional summary line, then the table. Mount it while `usePrint`
 * reports `printing`; the browser's print dialog offers "Save as PDF".
 */
export function PrintTable({
  title,
  subtitle,
  summary,
  headers,
  rows,
  landscape = false,
}: {
  title: string;
  subtitle?: string;
  /** Label/value pairs above the table ("Present 38 · Late 2"). */
  summary?: { label: string; value: string | number }[];
  headers: string[];
  rows: TableCell[][];
  /** A4 landscape (wide tables such as a weekly timetable). */
  landscape?: boolean;
}) {
  // Printing doesn't wait for the settings: the school's defaults stand in until they arrive.
  const profile = useSchoolDocumentProfile().data ?? schoolProfileNow();
  return (
    <PrintSheet title={title}>
      {landscape && <style>{"@page { size: A4 landscape; }"}</style>}
      <div className="space-y-4 text-fg">
        <Letterhead profile={profile} layout="stacked" title={title} subtitle={subtitle} />
        {summary && (
          <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
            {summary.map((s) => (
              <div key={s.label} className="flex gap-1.5">
                <dt className="text-fg-muted">{s.label}</dt>
                <dd className="font-semibold tabular">{s.value}</dd>
              </div>
            ))}
          </dl>
        )}
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              {headers.map((h) => (
                <th key={h} className="border-b border-border px-2 py-1.5 text-left font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="break-inside-avoid">
                {r.map((c, j) => (
                  <td key={j} className="border-b border-border px-2 py-1 tabular">
                    {c ?? ""}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </PrintSheet>
  );
}
