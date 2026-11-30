import { AlertTriangle, CheckCircle2, CloudUpload, FileText, Table2 } from "lucide-react";

import { BarcodeStat } from "@/components/charts/BarcodeStat";
import { Callout } from "@/components/ui/Callout";
import { Card } from "@/components/ui/card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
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
}: {
  file: { name: string; size: number } | null;
  progress: number;
  onFile: (file: File) => void;
  onRemove: () => void;
  onError: (message: string) => void;
}) {
  return (
    <Card title="Upload" icon={CloudUpload} iconStyle="tile" className="h-full">
      <div className="space-y-5">
        <FileDropzone accept={IMPORT_ACCEPT} maxBytes={IMPORT_MAX_BYTES} hint="Supports .xlsx, .csv · Max 5 MB" onFiles={([f]) => onFile(f)} onError={onError} />
        {file && <FileRow name={file.name} size={file.size} progress={progress} status={progress < 100 ? "Reading…" : "Uploaded"} onRemove={onRemove} />}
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
