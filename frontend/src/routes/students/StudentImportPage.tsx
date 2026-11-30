import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, CheckCircle2, Download, Loader2, RotateCcw } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/PageHeader";
import { ImportSummaryCard, MapColumnsCard, UploadCard, type ImportTargetValue } from "@/components/students/import/ImportPanels";
import { ReviewTable } from "@/components/students/import/ReviewTable";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { IconTile } from "@/components/ui/IconTile";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Stepper } from "@/components/ui/Stepper";
import { useImportStudents, useStudentAcademics } from "@/hooks/students/useStudents";
import { autoMapHeaders, downloadImportTemplate, missingRequired, parseImportFile, rowsFromTable } from "@/lib/studentImport";
import { stepSlide } from "@/lib/motion";
import { studentService } from "@/services/student";
import type { ImportField, ImportResult, ImportRow } from "@/types/student";

const STEPS = [
  { id: "upload", label: "Upload File" },
  { id: "map", label: "Map Columns" },
  { id: "review", label: "Review & Validate" },
  { id: "import", label: "Import" },
];

/** Students › Bulk Import (design image 6). */
export function StudentImportPage() {
  const navigate = useNavigate();
  const academics = useStudentAcademics();
  const importer = useImportStudents();
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1);
  const [file, setFile] = useState<{ name: string; size: number } | null>(null);
  const [readProgress, setReadProgress] = useState(0);
  const [table, setTable] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<(ImportField | null)[]>([]);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [target, setTarget] = useState<ImportTargetValue>({ yearId: "", classId: "", sectionId: "" });
  const [skipErrors, setSkipErrors] = useState(true);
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
  const toImport = skipErrors ? validRows : errorCount ? [] : validated;
  const targetName = academics.data?.sections.find((s) => s.id === target.sectionId);

  const go = (n: number) => {
    setDirection(n > step ? 1 : -1);
    setStep(n);
  };

  const readFile = async (f: File) => {
    setFile({ name: f.name, size: f.size });
    setReadProgress(30);
    try {
      const data = await parseImportFile(f);
      if (data.length < 2) throw new Error("The file has no data rows.");
      setTable(data);
      setMapping(autoMapHeaders(data[0]));
      setReadProgress(100);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't read that file.");
      setFile(null);
      setReadProgress(0);
    }
  };

  const toReview = () => {
    setRows(rowsFromTable(table, mapping));
    go(2);
  };

  const runImport = async () => {
    if (!toImport.length) return;
    setDone(0);
    go(3);
    try {
      const res = await importer.mutateAsync({ rows: toImport, target, onProgress: setDone });
      setResult({ ...res, skipped: validated.length - toImport.length });
      toast.success(`${res.imported} students imported.`);
    } catch {
      toast.error("The import stopped. Please try again.");
      go(2);
    }
  };

  const restart = () => {
    setFile(null);
    setTable([]);
    setMapping([]);
    setRows([]);
    setResult(null);
    setReadProgress(0);
    go(0);
  };

  const summary = (
    <ImportSummaryCard
      total={validated.length}
      valid={validRows.length}
      errors={errorCount}
      target={target}
      onTargetChange={setTarget}
      academics={academics.data}
    />
  );

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        breadcrumbs={[{ label: "Students", to: "/students/list" }, { label: "Bulk Import" }]}
        title="Import Students"
        description="Add many students at once from an Excel or CSV file."
        actions={
          <Button variant="outline-primary" size="lg" shape="pill" onClick={() => void downloadImportTemplate()}>
            <Download aria-hidden />
            Download Template
          </Button>
        }
      />

      <Card className="px-card py-6 sm:px-10">
        <Stepper steps={STEPS} current={step} size="lg" onStepClick={(i) => (i < step && step < 3 ? go(i) : undefined)} />
      </Card>

      <AnimatePresence mode="wait" initial={false} custom={direction}>
        <motion.div key={step} custom={direction} variants={stepSlide} initial="enter" animate="center" exit="exit" className="space-y-grid">
          {step === 0 && (
            <>
              <div className="grid gap-grid xl:grid-cols-dash-3-2">
                <UploadCard file={file} progress={readProgress} onFile={(f) => void readFile(f)} onRemove={restart} onError={(m) => toast.error(m)} />
                {summary}
              </div>
              <div className="flex justify-end">
                <Button size="lg" shape="pill" disabled={readProgress < 100} onClick={() => go(1)}>
                  Next: Map Columns
                  <ArrowRight aria-hidden />
                </Button>
              </div>
            </>
          )}

          {step === 1 && (
            <>
              <MapColumnsCard headers={table[0] ?? []} sample={table[1] ?? []} mapping={mapping} onChange={setMapping} />
              <div className="flex justify-between">
                <Button variant="outline" size="lg" shape="pill" onClick={() => go(0)}>
                  <ArrowLeft aria-hidden />
                  Back
                </Button>
                <Button size="lg" shape="pill" disabled={missingRequired(mapping).length > 0} onClick={toReview}>
                  Next: Review
                  <ArrowRight aria-hidden />
                </Button>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div className="grid gap-grid xl:grid-cols-dash-3-2">
                <UploadCard file={file} progress={readProgress} onFile={(f) => void readFile(f).then(() => go(1))} onRemove={restart} onError={(m) => toast.error(m)} />
                {summary}
              </div>
              <ReviewTable
                rows={validated}
                targetClassName={targetName ? targetName.className : ""}
                onEdit={(rowNo, field, value) => setRows((rs) => rs.map((r) => (r.rowNo === rowNo ? { ...r, values: { ...r.values, [field]: value } } : r)))}
                onRemove={(nos) => setRows((rs) => rs.filter((r) => !nos.includes(r.rowNo)))}
              />
              <Card className="sticky bottom-4 z-20 shadow-pop">
                <div className="flex flex-wrap items-center gap-3 px-card py-3">
                  <label className="flex items-center gap-2 text-sm text-fg">
                    <Checkbox checked={skipErrors} onCheckedChange={(v) => setSkipErrors(v === true)} />
                    Skip rows with errors
                  </label>
                  {!hasTarget && validated.some((r) => !r.values.className) && <span className="text-xs text-warning">Choose a target class for rows without a class.</span>}
                  <div className="ml-auto flex gap-3">
                    <Button variant="outline" size="lg" shape="pill" onClick={() => go(1)}>
                      Back
                    </Button>
                    <Button size="lg" shape="pill" disabled={!toImport.length || !target.yearId} onClick={() => void runImport()}>
                      Import {toImport.length} Students
                      <ArrowRight aria-hidden />
                    </Button>
                  </div>
                </div>
              </Card>
            </>
          )}

          {step === 3 && (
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
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
