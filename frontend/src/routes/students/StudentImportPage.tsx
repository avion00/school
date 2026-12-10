import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, CheckCircle2, Columns3, Download, FileDown, Loader2, RotateCcw, Table2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/PageHeader";
import { ImportCheckDialog, ImportSummaryCard, MapColumnsCard, UploadCard, type ImportTargetValue } from "@/components/students/import/ImportPanels";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StatusChip } from "@/components/ui/StatusChip";
import { IconTile } from "@/components/ui/IconTile";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { SheetEditor, type SheetColumn, type SheetRow } from "@/components/ui/SheetEditor";
import { useImportStudents, useStudentAcademics } from "@/hooks/students/useStudents";
import { autoFixValues, autoMapHeaders, BLOOD_GROUPS, downloadImportRows, downloadImportTemplate, GENDER_OPTIONS, IMPORT_FIELDS, missingRequired, normalizeDate, parseImportFile, rowsFromTable } from "@/lib/studentImport";
import { DURATION, EASE_OUT } from "@/lib/motion";
import { studentService } from "@/services/student";
import type { ImportField, ImportResult, ImportRow } from "@/types/student";

const WIDTH: Partial<Record<ImportField, number>> = { name: 190, gender: 110, dateOfBirth: 150, className: 130, section: 96, guardianName: 180, phone: 160, email: 210, address: 200, bloodGroup: 110 };
const blankValues = () => Object.fromEntries(IMPORT_FIELDS.map((f) => [f.field, ""])) as Record<ImportField, string>;
const reveal = { initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -8 }, transition: { duration: DURATION.normal, ease: EASE_OUT } };

/** Students › Bulk Import: upload, fix in the sheet, import — all on one page. */
export function StudentImportPage() {
  const navigate = useNavigate();
  const academics = useStudentAcademics();
  const importer = useImportStudents();
  const [file, setFile] = useState<{ name: string; size: number } | null>(null);
  const [readProgress, setReadProgress] = useState(0);
  const [table, setTable] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<(ImportField | null)[]>([]);
  const [showMapping, setShowMapping] = useState(false);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [target, setTarget] = useState<ImportTargetValue>({ yearId: "", classId: "", sectionId: "" });
  const [checking, setChecking] = useState(false);
  const [importing, setImporting] = useState(false);
  const [done, setDone] = useState(0);
  const [result, setResult] = useState<ImportResult | null>(null);

  // Default the target year to the current academic year.
  useEffect(() => {
    const current = academics.data?.years.find((y) => y.isCurrent);
    if (current && !target.yearId) setTarget((t) => ({ ...t, yearId: current.id }));
  }, [academics.data, target.yearId]);

  const hasTarget = !!(target.classId && target.sectionId);
  const validated = useMemo(
    () => (academics.data ? studentService.validateImport(rows, academics.data, hasTarget) : rows.map((r) => ({ ...r, errors: [] }))),
    [rows, academics.data, hasTarget],
  );
  const errorCount = validated.filter((r) => r.errors.length).length;
  const validRows = validated.filter((r) => !r.errors.length);
  // Only valid rows are imported; rows with problems are confirmed away first.
  const toImport = validRows;
  const targetName = academics.data?.sections.find((s) => s.id === target.sectionId);
  const classNames = useMemo(() => (academics.data?.classes ?? []).map((c) => c.name), [academics.data]);

  // The review sheet: one column per field, suggestions where the answer is a fixed list.
  const sheetColumns = useMemo<SheetColumn<ImportField>[]>(
    () =>
      IMPORT_FIELDS.map((f) => ({
        field: f.field,
        header: f.label,
        required: f.required,
        width: WIDTH[f.field],
        options: f.field === "gender" ? GENDER_OPTIONS : f.field === "bloodGroup" ? BLOOD_GROUPS : f.field === "className" ? classNames : undefined,
        placeholder: f.field === "className" && targetName ? targetName.className : f.field === "section" && targetName ? targetName.name : undefined,
        date: f.field === "dateOfBirth" ? { toIso: normalizeDate, max: new Date().toISOString().slice(0, 10) } : undefined,
      })),
    [classNames, targetName],
  );
  const sheetRows = useMemo<SheetRow<ImportField>[]>(() => validated.map((r) => ({ id: r.rowNo, values: r.values, errors: r.errors })), [validated]);

  const loaded = readProgress === 100 && table.length > 1;
  const unmapped = loaded ? missingRequired(mapping) : [];
  const mappedCount = mapping.filter(Boolean).length;

  const readFile = async (f: File) => {
    setFile({ name: f.name, size: f.size });
    setReadProgress(30);
    setResult(null);
    try {
      const data = await parseImportFile(f);
      if (data.length < 2) throw new Error("The file has no data rows.");
      const auto = autoMapHeaders(data[0]);
      setTable(data);
      setMapping(auto);
      setRows(rowsFromTable(data, auto));
      setShowMapping(missingRequired(auto).length > 0);
      setReadProgress(100);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't read that file.");
      setFile(null);
      setReadProgress(0);
    }
  };

  // Changing which column is which reloads the rows from the file.
  const changeMapping = (next: (ImportField | null)[]) => {
    setMapping(next);
    setRows(rowsFromTable(table, next));
  };

  const runImport = async () => {
    if (!toImport.length) return;
    setDone(0);
    setImporting(true);
    try {
      const res = await importer.mutateAsync({ rows: toImport, target, onProgress: setDone });
      setResult({ ...res, skipped: validated.length - toImport.length });
      toast.success(`${res.imported} students imported.`);
    } catch {
      toast.error("The import stopped. Please try again.");
    } finally {
      setImporting(false);
    }
  };

  const restart = () => {
    setFile(null);
    setTable([]);
    setMapping([]);
    setRows([]);
    setResult(null);
    setReadProgress(0);
    setShowMapping(false);
  };

  return (
    <div className="space-y-grid">
      <PageHeader
        size="display"
        breadcrumbs={[{ label: "Students", to: "/students/list" }, { label: "Bulk Import" }]}
        title="Import Students"
        description="Upload an Excel or CSV file, fix anything that's wrong right here, then import."
        actions={
          <Button variant="outline-primary" size="lg" shape="pill" onClick={() => void downloadImportTemplate()}>
            <Download aria-hidden />
            Download Template
          </Button>
        }
      />

      <div className="grid gap-grid xl:grid-cols-dash-3-2">
        <UploadCard file={file} progress={readProgress} onFile={(f) => void readFile(f)} onRemove={restart} onError={(m) => toast.error(m)}>
          <dl className="grid grid-cols-3 divide-x divide-border/60 rounded-tile bg-surface-muted py-3">
            {[
              { label: "Rows in file", value: Math.max(0, table.length - 1) },
              { label: "Columns", value: (table[0] ?? []).length },
              { label: "Columns matched", value: `${mappedCount}/${(table[0] ?? []).length}` },
            ].map((f) => (
              <div key={f.label} className="px-3 text-center">
                <dt className="text-xs text-fg-muted">{f.label}</dt>
                <dd className="text-lg font-semibold tabular text-fg">{f.value}</dd>
              </div>
            ))}
          </dl>
          <p className="text-xs text-fg-muted">The rows are below, ready to check and fix. To use a different file, remove this one with ✕.</p>
        </UploadCard>
        <ImportSummaryCard total={validated.length} valid={validRows.length} errors={errorCount} target={target} onTargetChange={setTarget} academics={academics.data} />
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {importing || result ? (
          <motion.div key="result" {...reveal}>
            <Card>
              <div className="mx-auto flex max-w-lg flex-col items-center gap-4 px-card py-12 text-center" aria-live="polite">
                {result ? (
                  <>
                    <IconTile icon={CheckCircle2} tone="success" size="lg" round />
                    <h2 className="text-2xl font-semibold text-fg">{result.imported} students imported</h2>
                    <p className="text-sm text-fg-muted">
                      {result.skipped ? `${result.skipped} rows with errors were skipped. ` : ""}
                      {result.failed.length ? `${result.failed.length} rows failed: ${result.failed.map((f) => `row ${f.rowNo}`).join(", ")}.` : "They now appear in the student list."}
                    </p>
                    <div className="mt-2 flex flex-wrap justify-center gap-3">
                      <Button variant="outline" shape="pill" size="lg" onClick={restart}>
                        <RotateCcw aria-hidden />
                        Import another file
                      </Button>
                      <Button shape="pill" size="lg" onClick={() => navigate("/students/list?tab=new")}>
                        View Students
                        <ArrowRight aria-hidden />
                      </Button>
                    </div>
                  </>
                ) : (
                  <>
                    <Loader2 className="h-10 w-10 animate-spin text-primary" aria-hidden />
                    <h2 className="text-xl font-semibold text-fg">Importing students…</h2>
                    <ProgressBar value={done} max={toImport.length} size="md" label="Import progress" className="w-full" />
                    <p className="text-sm text-fg-muted tabular">
                      {done} of {toImport.length}
                    </p>
                  </>
                )}
              </div>
            </Card>
          </motion.div>
        ) : loaded ? (
          <motion.div key="sheet" {...reveal} className="space-y-grid">
            <AnimatePresence initial={false}>
              {(showMapping || unmapped.length > 0) && (
                <motion.div key="map" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: DURATION.normal, ease: EASE_OUT }} className="overflow-hidden">
                  <MapColumnsCard headers={table[0] ?? []} sample={table[1] ?? []} mapping={mapping} onChange={changeMapping} />
                </motion.div>
              )}
            </AnimatePresence>

            <Card
              title="Review & Fix"
              icon={Table2}
              iconStyle="tile"
              subtitle={
                unmapped.length
                  ? `Match a column to ${unmapped.map((f) => f.label).join(", ")} above to continue.`
                  : errorCount
                    ? `${errorCount} ${errorCount === 1 ? "row needs" : "rows need"} attention. Red cells show what to fix; every change is checked as you type.`
                    : "Every row is ready. You can still change anything before importing."
              }
            >
              <SheetEditor
                caption="Rows to import"
                columns={sheetColumns}
                rows={sheetRows}
                onChange={(next) => setRows(next.map((r) => ({ rowNo: r.id, values: r.values })))}
                autoFix={(values) => autoFixValues(values, classNames)}
                newRow={blankValues}
                actions={
                  <>
                    <Button variant={showMapping ? "soft" : "outline"} size="sm" shape="pill" onClick={() => setShowMapping((v) => !v)} aria-expanded={showMapping}>
                      <Columns3 aria-hidden /> Columns {mappedCount}/{(table[0] ?? []).length}
                    </Button>
                    <Button variant="outline" size="sm" shape="pill" onClick={() => void downloadImportRows(rows)}>
                      <FileDown aria-hidden /> Download
                    </Button>
                  </>
                }
              />
            </Card>

            <Card className="sticky bottom-4 z-20 shadow-pop">
              <div className="flex flex-wrap items-center gap-3 px-card py-3">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <StatusChip tone="success" dot>
                    {validRows.length} ready
                  </StatusChip>
                  {errorCount > 0 && (
                    <StatusChip tone="danger" dot>
                      {errorCount} to fix
                    </StatusChip>
                  )}
                </div>
                {!hasTarget && validated.some((r) => !r.values.className) && <span className="text-xs text-warning">Choose a target class for rows without a class.</span>}
                <div className="ml-auto flex gap-3">
                  <Button variant="outline" size="lg" shape="pill" onClick={restart}>
                    Start over
                  </Button>
                  <Button size="lg" shape="pill" disabled={!toImport.length || !target.yearId || unmapped.length > 0} onClick={() => (errorCount ? setChecking(true) : void runImport())}>
                    Import {toImport.length} {toImport.length === 1 ? "Student" : "Students"}
                    <ArrowRight aria-hidden />
                  </Button>
                </div>
              </div>
            </Card>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <ImportCheckDialog
        open={checking}
        valid={validRows.length}
        problems={validated
          .filter((r) => r.errors.length)
          .map((r) => ({ rowNo: r.rowNo, name: r.values.name, errors: r.errors.map((e) => ({ label: IMPORT_FIELDS.find((f) => f.field === e.field)?.label ?? e.field, message: e.message })) }))}
        onFix={() => {
          setChecking(false);
          document.querySelector('[role="grid"][aria-label="Rows to import"]')?.scrollIntoView({ behavior: "smooth", block: "center" });
        }}
        onImportValid={() => {
          setChecking(false);
          void runImport();
        }}
      />
    </div>
  );
}
