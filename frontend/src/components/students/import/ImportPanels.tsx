import type React from "react";
import { AlertTriangle, CheckCircle2, CloudUpload, FileText, Table2 } from "lucide-react";

import { BarcodeStat } from "@/components/charts/BarcodeStat";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { Card } from "@/components/ui/card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Divider } from "@/components/ui/Divider";
import { FileDropzone, FileRow } from "@/components/ui/FileDropzone";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { StatusChip } from "@/components/ui/StatusChip";
import { IMPORT_ACCEPT, IMPORT_FIELDS, IMPORT_MAX_BYTES, missingRequired } from "@/lib/studentImport";
import type { AcademicOptions, ImportField } from "@/types/student";

export interface ImportTargetValue {
  yearId: string;
  classId: string;
  sectionId: string;
}

/** Upload card: drop zone, or the chosen file with its read progress. */
export function UploadCard({
  file,
  progress,
  onFile,
  onRemove,
  onError,
  children,
}: {
  file: { name: string; size: number } | null;
  progress: number;
  onFile: (file: File) => void;
  onRemove: () => void;
  onError: (message: string) => void;
  /** Shown under the file once it is read (facts about the file). */
  children?: React.ReactNode;
}) {
  return (
    <Card title="Upload" icon={CloudUpload} iconStyle="tile" className="h-full">
      <div className="space-y-5">
        {/* Once a file is in, the row is enough; remove it to pick another. */}
        {!(file && progress === 100) && <FileDropzone accept={IMPORT_ACCEPT} maxBytes={IMPORT_MAX_BYTES} hint="Supports .xlsx, .csv · Max 5 MB" onFiles={([f]) => onFile(f)} onError={onError} />}
        {file && <FileRow name={file.name} size={file.size} progress={progress} status={progress < 100 ? "Reading…" : "Uploaded"} onRemove={onRemove} />}
        {file && progress === 100 && children}
      </div>
    </Card>
  );
}

/** Total / Valid / Errors barcodes + the class the rows go into. */
export function ImportSummaryCard({
  total,
  valid,
  errors,
  target,
  onTargetChange,
  academics,
}: {
  total: number;
  valid: number;
  errors: number;
  target: ImportTargetValue;
  onTargetChange: (t: ImportTargetValue) => void;
  academics: AcademicOptions | undefined;
}) {
  const sectionOptions = (academics?.sections ?? []).map((s) => ({ value: `${s.classId}|${s.id}`, label: `${s.className} · Section ${s.name}` }));
  return (
    <Card title="Import Summary" icon={FileText} iconStyle="tile" className="h-full">
      <div className="flex gap-4">
        <BarcodeStat className="flex-1" label="Total Rows" value={total} tone="neutral" />
        <Divider orientation="vertical" />
        <BarcodeStat className="flex-1" label="Valid" value={valid} tone="success" ratio={total ? valid / total : 0} />
        <Divider orientation="vertical" />
        <BarcodeStat className="flex-1" label="Errors" value={errors} tone="danger" ratio={total ? errors / total : 0} />
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-3 rounded-tile bg-surface-muted p-3">
        <span className="text-sm font-medium text-fg-muted">Target Class:</span>
        <PremiumSelect
          className="min-w-[14rem] flex-1"
          aria-label="Target class and section"
          value={target.classId && target.sectionId ? `${target.classId}|${target.sectionId}` : ""}
          onChange={(v) => {
            const [classId, sectionId] = v.split("|");
            onTargetChange({ ...target, classId, sectionId });
          }}
          options={sectionOptions}
          placeholder="Choose class · section"
        />
      </div>
    </Card>
  );
}

export interface MapField<F extends string> {
  field: F;
  label: string;
  required?: boolean;
}

/** Map Columns step: each file column → a field (or skip). */
export function MapColumnsCard<F extends string = ImportField>({
  headers,
  sample,
  mapping,
  onChange,
  fields = IMPORT_FIELDS as unknown as MapField<F>[],
}: {
  headers: string[];
  sample: string[];
  mapping: (F | null)[];
  onChange: (mapping: (F | null)[]) => void;
  /** The fields a column can become (default: the student fields). */
  fields?: MapField<F>[];
}) {
  const missing = fields === (IMPORT_FIELDS as unknown) ? missingRequired(mapping as unknown as (ImportField | null)[]) : fields.filter((f) => f.required && !mapping.includes(f.field));
  const rows = headers.map((h, i) => ({ i, header: h || `Column ${i + 1}`, sample: sample[i] ?? "" }));
  const fieldOptions = [{ value: "", label: "Don't import" }, ...fields.map((f) => ({ value: f.field as string, label: `${f.label}${f.required ? " *" : ""}` }))];
  const columns: DataTableColumn<(typeof rows)[number]>[] = [
    { key: "header", header: "Column in your file", render: (r) => <span className="font-medium">{r.header}</span> },
    { key: "sample", header: "First value", render: (r) => <span className="text-fg-muted">{r.sample || "—"}</span>, hideOnMobile: true },
    {
      key: "field",
      header: "Import as",
      width: "w-64",
      render: (r) => (
        <PremiumSelect
          aria-label={`Import ${r.header} as`}
          value={mapping[r.i] ?? ""}
          onChange={(v) => {
            const next = mapping.map((m, j) => (j === r.i ? ((v || null) as F | null) : m === v ? null : m));
            onChange(next);
          }}
          options={fieldOptions}
        />
      ),
    },
    {
      key: "state",
      header: "",
      render: (r) => (mapping[r.i] ? <CheckCircle2 className="h-5 w-5 text-success" aria-label="Mapped" /> : <span className="text-xs text-fg-muted">Skipped</span>),
    },
  ];
  return (
    <Card title="Map Columns" icon={Table2} iconStyle="tile" subtitle="We matched your columns automatically. Check them before continuing.">
      <div className="space-y-5">
        <DataTable empty={{ title: "No columns found", description: "Upload a file with a header row." }} caption="Column mapping" columns={columns} rows={rows} rowKey={(r) => r.i} minWidth="min-w-[32rem]" />
        {missing.length > 0 ? (
          <Callout tone="warning" icon={AlertTriangle} title="Required fields not mapped">
            Map a column to {missing.map((m) => m.label).join(", ")} to continue.
          </Callout>
        ) : (
          <div className="flex flex-wrap gap-2">
            {fields.filter((f) => f.required).map((f) => (
              <StatusChip key={f.field} tone="success" appearance="outline">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                {f.label}
              </StatusChip>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
}

/** Asked before importing while some rows still have problems: fix them, or import only the valid rows. */
export function ImportCheckDialog({
  open,
  problems,
  valid,
  onFix,
  onImportValid,
}: {
  open: boolean;
  /** Rows with problems, each with its row number and messages. */
  problems: { rowNo: number; name: string; errors: { label: string; message: string }[] }[];
  valid: number;
  onFix: () => void;
  onImportValid: () => void;
}) {
  const byColumn = new Map<string, number>();
  for (const p of problems) for (const e of new Set(p.errors.map((x) => x.label))) byColumn.set(e, (byColumn.get(e) ?? 0) + 1);
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onFix()}>
      <DialogContent className="flex max-h-[88vh] max-w-xl flex-col gap-0 overflow-hidden rounded-card p-0 shadow-pop data-[state=open]:slide-in-from-bottom-3 data-[state=open]:duration-300 data-[state=closed]:duration-200">
        <div className="flex items-start gap-3.5 px-6 pb-4 pt-6">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill bg-warning-soft text-warning">
            <AlertTriangle className="h-5 w-5" aria-hidden />
          </span>
          <div className="min-w-0 pr-6">
            <DialogTitle className="text-title font-semibold tracking-tight text-fg">
              {problems.length} {problems.length === 1 ? "row still has" : "rows still have"} problems
            </DialogTitle>
            <DialogDescription className="mt-1 text-sm text-fg-muted">
              Fix them now, or import the {valid} valid {valid === 1 ? "student" : "students"} and leave these rows out.
            </DialogDescription>
          </div>
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-6 pb-5">
          <div className="flex flex-wrap gap-1.5">
            {[...byColumn].map(([label, n]) => (
              <StatusChip key={label} tone="danger" size="sm">
                {label}: {n} {n === 1 ? "row" : "rows"}
              </StatusChip>
            ))}
          </div>
          <ul className="max-h-64 divide-y divide-border/60 overflow-y-auto rounded-tile border border-border">
            {problems.map((p) => (
              <li key={p.rowNo} className="flex items-start gap-3 px-3 py-2.5">
                <span className="mt-0.5 w-12 shrink-0 text-xs font-semibold tabular text-danger">Row {p.rowNo}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-fg">{p.name || "No name"}</p>
                  <p className="text-xs text-fg-muted">{p.errors.map((e) => `${e.label}: ${e.message}`).join(" · ")}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border bg-surface-muted/50 px-6 py-4">
          <Button variant="outline" shape="pill" onClick={onFix}>
            Fix them first
          </Button>
          <Button shape="pill" onClick={onImportValid} disabled={!valid}>
            Import {valid} valid {valid === 1 ? "student" : "students"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
