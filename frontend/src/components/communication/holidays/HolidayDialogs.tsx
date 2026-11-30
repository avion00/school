import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CalendarX2, CheckCircle2, FileSpreadsheet, Receipt, Users } from "lucide-react";
import { toast } from "sonner";

import { HOLIDAY_TYPE, fmtCount, longDate } from "@/components/communication/meta";
import { Button } from "@/components/ui/button";
import { CountUp } from "@/components/ui/CountUp";
import { DateInput } from "@/components/ui/DateInput";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FileDropzone, FileRow } from "@/components/ui/FileDropzone";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusChip } from "@/components/ui/StatusChip";
import { Switch } from "@/components/ui/switch";
import { useAddHoliday, useImportHolidays, useUpdateHoliday } from "@/hooks/communication/useCommunication";
import { bsRangeLabel } from "@/lib/communication/bs";
import { normalizeDate, parseImportFile } from "@/lib/studentImport";
import { cn } from "@/lib/utils";
import { holidayService, previewImport, type HolidayRow, type ImportRow } from "@/services/holidayService";
import type { Holiday, HolidayType } from "@/types/communication";

const TYPES: HolidayType[] = ["public", "festival", "school-break"];
const APPLIES: { value: Holiday["appliesTo"]; label: string }[] = [
  { value: "all", label: "Everyone" },
  { value: "students", label: "Students only" },
  { value: "staff", label: "Staff only" },
];

/** Add or edit a holiday, with what it changes before you save. */
export function HolidayDialog({ open, onOpenChange, holiday }: { open: boolean; onOpenChange: (open: boolean) => void; holiday?: HolidayRow | null }) {
  const [name, setName] = useState("");
  const [type, setType] = useState<HolidayType>("public");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [applies, setApplies] = useState<Holiday["appliesTo"]>("all");
  const [notify, setNotify] = useState(true);
  const [tried, setTried] = useState(false);
  const add = useAddHoliday();
  const update = useUpdateHoliday();

  useEffect(() => {
    if (!open) return;
    setTried(false);
    setName(holiday?.name ?? "");
    setType(holiday && holiday.type !== "closure" ? holiday.type : "public");
    setFrom(holiday?.from ?? "");
    setTo(holiday?.to ?? "");
    setApplies(holiday?.appliesTo ?? "all");
    setNotify(!holiday?.notified);
  }, [open, holiday]);

  const valid = name.trim() && from && to && to >= from;
  // Sync and cheap: the preview updates as the dates change.
  const impact = useMemo(() => (from && to && to >= from ? holidayService.impact({ from, to, appliesTo: applies }, holiday?.id) : null), [from, to, applies, holiday?.id]);

  const save = () => {
    setTried(true);
    if (!valid) return;
    const input = { name, type, from, to, appliesTo: applies };
    const done = () => {
      toast.success(`${name} saved. Timetable, attendance and fee dates updated.`);
      onOpenChange(false);
    };
    if (holiday) update.mutate({ id: holiday.id, input, notify }, { onSuccess: done });
    else add.mutate({ input, notify }, { onSuccess: done });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{holiday ? "Edit holiday" : "Add holiday"}</DialogTitle>
          <DialogDescription>Add it once: the timetable, attendance, fee due dates and exams follow.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <FormField label="Name" required error={tried && !name.trim() ? "Give the holiday a name." : undefined}>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Prithvi Jayanti" />
          </FormField>
          <FormField label="Type">
            <SegmentedControl ariaLabel="Holiday type" semantics="radio" variant="pills" size="sm" value={type} onChange={(v) => setType(v as HolidayType)} options={TYPES.map((t) => ({ value: t, label: HOLIDAY_TYPE[t].label }))} />
          </FormField>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="From" required error={tried && !from ? "Choose a date." : undefined} hint={from ? bsRangeLabel(from, from) : undefined}>
              <DateInput value={from} onChange={(e) => { setFrom(e.target.value); if (!to || to < e.target.value) setTo(e.target.value); }} />
            </FormField>
            <FormField label="To" required error={tried && to < from ? "The end is before the start." : undefined} hint={to ? bsRangeLabel(to, to) : undefined}>
              <DateInput value={to} min={from} onChange={(e) => setTo(e.target.value)} />
            </FormField>
          </div>
          <FormField label="Applies to">
            <SegmentedControl ariaLabel="Applies to" semantics="radio" variant="pills" size="sm" value={applies} onChange={(v) => setApplies(v as Holiday["appliesTo"])} options={APPLIES} />
          </FormField>
          <ImpactPreview impact={impact} />
          <label className="flex items-center gap-2.5 text-sm text-fg">
            <Switch checked={notify} onCheckedChange={setNotify} aria-label="Notify parents and staff" />
            Notify parents, students and staff now (app)
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" shape="pill" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button shape="pill" onClick={save} loading={add.isPending || update.isPending}>
            {holiday ? "Save changes" : "Add holiday"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ImpactPreview({ impact }: { impact: ReturnType<typeof holidayService.impact> | null }) {
  if (!impact) return null;
  const rows = [
    { icon: CalendarX2, value: impact.timetableDays, text: "timetable days affected" },
    { icon: Receipt, value: impact.feeDueDates, text: impact.feeMovesTo ? `fee due dates move to ${longDate(impact.feeMovesTo)}` : "fee due dates move" },
    { icon: AlertTriangle, value: impact.exams, text: "exam days on these dates", warn: impact.exams > 0 },
    { icon: Users, value: impact.events, text: "events on these dates", warn: impact.events > 0 },
  ];
  return (
    <section aria-label="What this changes" aria-live="polite" className="rounded-tile bg-surface-muted p-3">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-fg-muted">Before you save</p>
      <ul className="grid gap-1.5 sm:grid-cols-2">
        {rows.map((r) => {
          const Icon = r.icon;
          return (
            <li key={r.text} className={cn("flex items-center gap-2 text-sm", r.warn ? "text-warning" : "text-fg")}>
              <Icon className="h-4 w-4 shrink-0" aria-hidden />
              <span>
                <strong className="tabular">
                  <CountUp value={r.value} duration={0.3} />
                </strong>{" "}
                {r.text}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Government holiday list (CSV / Excel: name, date or from/to, type) with a preview before saving. */
export function ImportHolidaysDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [rows, setRows] = useState<ImportRow[] | null>(null);
  const [parsing, setParsing] = useState(false);
  const commit = useImportHolidays();

  useEffect(() => {
    if (!open) {
      setFile(null);
      setRows(null);
    }
  }, [open]);

  const read = async (f: File) => {
    setFile(f);
    setParsing(true);
    try {
      const table = await parseImportFile(f);
      const [head, ...body] = table;
      const records = body
        .filter((r) => r.some((c) => String(c ?? "").trim()))
        .map((r) => {
          const rec: Record<string, string> = {};
          head.forEach((h, i) => {
            const raw = String(r[i] ?? "").trim();
            const key = String(h).trim().toLowerCase();
            rec[key] = /date|from|to|start|end/.test(key) ? (normalizeDate(raw) ?? raw) : raw;
          });
          return rec;
        });
      setRows(previewImport(records));
    } catch {
      toast.error("Couldn't read that file. Use CSV or Excel with Name and Date columns.");
      setFile(null);
    } finally {
      setParsing(false);
    }
  };

  const ok = rows?.filter((r) => !r.problem && !r.duplicate).length ?? 0;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Import government holiday list</DialogTitle>
          <DialogDescription>CSV or Excel with columns Name, Date (or From and To) and Type. Nothing is saved until you confirm.</DialogDescription>
        </DialogHeader>
        {!file ? (
          <FileDropzone accept=".csv,.xlsx,.xls" maxBytes={2 * 1024 * 1024} onFiles={(f) => f[0] && void read(f[0])} hint="CSV or Excel, up to 2 MB" onError={(m) => toast.error(m)} />
        ) : (
          <FileRow name={file.name} size={file.size} state={parsing ? "extracting" : "done"} detail={parsing ? "Reading rows…" : undefined} status={rows ? `${rows.length} rows` : "Reading"} onRemove={() => { setFile(null); setRows(null); }} />
        )}
        {rows && (
          <div className="max-h-72 overflow-y-auto rounded-tile border border-border">
            <table className="w-full text-sm">
              <caption className="sr-only">Rows found in the file</caption>
              <thead className="sticky top-0 bg-surface-muted text-left text-xs text-fg-muted">
                <tr>
                  <th className="px-3 py-2">Row</th>
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Dates</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Check</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((r) => (
                  <tr key={r.row}>
                    <td className="px-3 py-2 tabular text-fg-muted">{r.row}</td>
                    <td className="px-3 py-2">{r.name || "—"}</td>
                    <td className="px-3 py-2 tabular">{r.from === r.to ? r.from : `${r.from} → ${r.to}`}</td>
                    <td className="px-3 py-2">{HOLIDAY_TYPE[r.type].label}</td>
                    <td className="px-3 py-2">
                      {r.problem ? <StatusChip tone="danger">{r.problem}</StatusChip> : r.duplicate ? <StatusChip tone="neutral">Already added</StatusChip> : <StatusChip tone="success"><CheckCircle2 className="h-3 w-3" aria-hidden />Ready</StatusChip>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <DialogFooter className="items-center">
          <span className="mr-auto flex items-center gap-2 text-xs text-fg-muted">
            <FileSpreadsheet className="h-4 w-4" aria-hidden /> Example: Name, Date, Type → “Prithvi Jayanti, 2026-01-11, Public”
          </span>
          <Button variant="outline" shape="pill" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            shape="pill"
            disabled={!ok}
            loading={commit.isPending}
            onClick={() => rows && commit.mutate(rows, { onSuccess: (n) => { toast.success(`${fmtCount(n)} holidays imported.`); onOpenChange(false); } })}
          >
            Import {ok ? fmtCount(ok) : ""} holidays
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
