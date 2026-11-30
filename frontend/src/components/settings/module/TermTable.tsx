import { Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/DateInput";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { useFormat } from "@/hooks/useFormat";
import type { AcademicYearSetting } from "@/types/settings";

/** One academic year's dates and terms, each date also shown in BS. */
export function TermTable({ year, onChange, readOnly }: { year: AcademicYearSetting; onChange: (year: AcademicYearSetting) => void; readOnly?: boolean }) {
  const format = useFormat();
  const bs = (iso: string) => (iso ? format.date(iso, { calendar: "bs" }) : "—");
  const ad = (iso: string) => (iso ? format.date(iso, { calendar: "ad" }) : "—");
  const date = (label: string, value: string, set: (v: string) => void) =>
    readOnly ? (
      <span className="text-sm text-fg">
        {ad(value)}
        <span className="block text-xs text-fg-muted">{bs(value)}</span>
      </span>
    ) : (
      <span className="block">
        <DateInput aria-label={label} value={value} onChange={(e) => set(e.target.value)} />
        <span className="mt-1 block text-xs text-fg-muted">{bs(value)}</span>
      </span>
    );
  const setTerm = (i: number, patch: Partial<AcademicYearSetting["terms"][number]>) => onChange({ ...year, terms: year.terms.map((t, j) => (i === j ? { ...t, ...patch } : t)) });

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <p className="mb-1 text-xs font-medium text-fg-muted">Year starts</p>
          {date(`${year.name} start date`, year.start, (start) => onChange({ ...year, start }))}
        </div>
        <div>
          <p className="mb-1 text-xs font-medium text-fg-muted">Year ends</p>
          {date(`${year.name} end date`, year.end, (end) => onChange({ ...year, end }))}
        </div>
      </div>
      <ul aria-label={`Terms of ${year.name}`} className="space-y-2">
        {year.terms.map((term, i) => (
          <li key={term.id} className="grid items-start gap-2 rounded-tile bg-surface-muted p-3 sm:grid-cols-[minmax(0,9rem)_minmax(0,1fr)_minmax(0,1fr)_auto]">
            {readOnly ? <span className="text-sm font-medium text-fg">{term.name}</span> : <Input aria-label={`Name of term ${i + 1} in ${year.name}`} value={term.name} onChange={(e) => setTerm(i, { name: e.target.value })} />}
            {date(`${year.name} ${term.name} start date`, term.start, (start) => setTerm(i, { start }))}
            {date(`${year.name} ${term.name} end date`, term.end, (end) => setTerm(i, { end }))}
            {!readOnly && <IconButton icon={Trash2} label={`Remove ${term.name}`} size="sm" disabled={year.terms.length === 1} onClick={() => onChange({ ...year, terms: year.terms.filter((_, j) => j !== i) })} />}
          </li>
        ))}
      </ul>
      {!readOnly && (
        <Button
          variant="outline"
          size="xs"
          shape="pill"
          disabled={year.terms.length >= 4}
          onClick={() => onChange({ ...year, terms: [...year.terms, { id: `t${year.terms.length + 1}-${year.id}`, name: `Term ${year.terms.length + 1}`, start: year.terms[year.terms.length - 1]?.end ?? year.start, end: year.end }] })}
        >
          <Plus aria-hidden />
          Add term
        </Button>
      )}
    </div>
  );
}
