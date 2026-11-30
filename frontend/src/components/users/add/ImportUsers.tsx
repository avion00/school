import { useEffect, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Download, FileText } from "lucide-react";
import { toast } from "sonner";

import { withTwoStep } from "@/components/access/twoStep";
import { BarcodeStat } from "@/components/charts/BarcodeStat";
import { MapColumnsCard, UploadCard } from "@/components/students/import/ImportPanels";
import { ReviewTable } from "@/components/students/import/ReviewTable";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Divider } from "@/components/ui/Divider";
import { RuleToggleRow } from "@/components/ui/RuleToggleRow";
import { Stepper } from "@/components/ui/Stepper";
import { useAccessWrite } from "@/hooks/access/useAccessData";
import { mapUserHeaders, USER_IMPORT_FIELDS, USER_IMPORT_TEMPLATE, userRows, type UserImportField } from "@/lib/access/importUsers";
import { downloadTable } from "@/lib/exportTable";
import { stepSlide } from "@/lib/motion";
import { parseImportFile } from "@/lib/studentImport";
import { accessService } from "@/services/accessService";
import type { ImportUserRow, ProvisioningBatch } from "@/types/access";

const STEPS = [
  { id: "upload", label: "Upload File" },
  { id: "map", label: "Map Columns" },
  { id: "review", label: "Review & Create" },
];
const COLUMNS = USER_IMPORT_FIELDS.map((f) => ({ field: f.field, header: f.label }));

/** Add Users › Import File (the same steps as the student import). */
export function ImportUsers({ formId, onCreated, onState }: { formId: string; onCreated: (batch: ProvisioningBatch) => void; onState: (busy: boolean) => void }) {
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1);
  const [file, setFile] = useState<{ name: string; size: number } | null>(null);
  const [progress, setProgress] = useState(0);
  const [table, setTable] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<(UserImportField | null)[]>([]);
  const [rows, setRows] = useState<ImportUserRow[]>([]);
  const [sendSms, setSendSms] = useState(true);
  const importer = useAccessWrite(accessService.importUsers);

  // Checked after drawing: usernames and emails are compared across every school.
  const [checked, setChecked] = useState<ReturnType<typeof accessService.validateImport>>([]);
  useEffect(() => setChecked(accessService.validateImport(rows)), [rows]);
  const good = checked.filter((r) => !r.errors.length).length;
  const bad = checked.length - good;
  const missing = USER_IMPORT_FIELDS.filter((f) => f.required && !mapping.includes(f.field)).length;

  const go = (n: number) => {
    setDirection(n > step ? 1 : -1);
    setStep(n);
  };

  const restart = () => {
    setFile(null);
    setTable([]);
    setMapping([]);
    setRows([]);
    setProgress(0);
    go(0);
  };

  const readFile = async (f: File) => {
    setFile({ name: f.name, size: f.size });
    setProgress(30);
    try {
      const data = await parseImportFile(f);
      if (data.length < 2) throw new Error("The file has no data rows.");
      setTable(data);
      setMapping(mapUserHeaders(data[0]));
      setProgress(100);
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't read that file.");
      restart();
      return false;
    }
  };

  const review = () => {
    setRows(userRows(table, mapping));
    go(2);
  };

  /** The header's "Create Accounts" does whatever comes next. */
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (step === 0) {
      if (progress === 100) go(1);
      else toast.error("Choose a file first.");
    } else if (step === 1) {
      if (missing) toast.error("Map the required columns first.");
      else review();
    } else if (!good) toast.error("No row is ready. Fix the highlighted cells.");
    else if (!importer.isPending) {
      withTwoStep("users.create", () => {
        onState(true);
        importer.mutate({ rows, sendSms }, { onSuccess: onCreated, onSettled: () => onState(false) });
      });
    }
  };

  const summary = (
    <Card title="Import Summary" icon={FileText} iconStyle="tile" className="h-full">
      <div className="flex gap-4">
        <BarcodeStat className="flex-1" label="Total Rows" value={checked.length} tone="neutral" />
        <Divider orientation="vertical" />
        <BarcodeStat className="flex-1" label="Ready" value={good} tone="success" ratio={checked.length ? good / checked.length : 0} />
        <Divider orientation="vertical" />
        <BarcodeStat className="flex-1" label="Errors" value={bad} tone="danger" ratio={checked.length ? bad / checked.length : 0} />
      </div>
      <div className="mt-4">
        <RuleToggleRow title="Send login details by SMS" description="Imported accounts must change their password at the first sign-in." checked={sendSms} onCheckedChange={setSendSms} />
      </div>
      <Button type="button" variant="link" size="xs" className="mt-2 h-auto px-0" onClick={() => void downloadTable({ filename: "user-import-template", ...USER_IMPORT_TEMPLATE }, "excel")}>
        <Download aria-hidden /> Download template
      </Button>
    </Card>
  );

  return (
    <form id={formId} onSubmit={submit} noValidate className="space-y-grid">
      <Card className="px-card py-6 sm:px-10">
        <Stepper steps={STEPS} current={step} size="lg" onStepClick={(i) => (i < step ? go(i) : undefined)} />
      </Card>
      <AnimatePresence mode="wait" initial={false} custom={direction}>
        <motion.div key={step} custom={direction} variants={stepSlide} initial="enter" animate="center" exit="exit" className="space-y-grid">
          {step === 0 && (
            <>
              <div className="grid gap-grid xl:grid-cols-dash-3-2">
                <UploadCard file={file} progress={progress} onFile={(f) => void readFile(f)} onRemove={restart} onError={(m) => toast.error(m)} />
                {summary}
              </div>
              <div className="flex justify-end">
                <Button type="button" size="lg" shape="pill" disabled={progress < 100} onClick={() => go(1)}>
                  Next: Map Columns <ArrowRight aria-hidden />
                </Button>
              </div>
            </>
          )}
          {step === 1 && (
            <>
              <MapColumnsCard<UserImportField> headers={table[0] ?? []} sample={table[1] ?? []} mapping={mapping} onChange={setMapping} fields={USER_IMPORT_FIELDS} />
              <div className="flex justify-between">
                <Button type="button" variant="outline" size="lg" shape="pill" onClick={() => go(0)}>
                  <ArrowLeft aria-hidden /> Back
                </Button>
                <Button type="button" size="lg" shape="pill" disabled={missing > 0} onClick={review}>
                  Next: Review <ArrowRight aria-hidden />
                </Button>
              </div>
            </>
          )}
          {step === 2 && (
            <>
              <div className="grid gap-grid xl:grid-cols-dash-3-2">
                <UploadCard file={file} progress={progress} onFile={(f) => void readFile(f).then((ok) => ok && go(1))} onRemove={restart} onError={(m) => toast.error(m)} />
                {summary}
              </div>
              <ReviewTable<UserImportField>
                rows={checked}
                editable={COLUMNS}
                onEdit={(rowNo, field, value) => setRows((rs) => rs.map((r) => (r.rowNo === rowNo ? { ...r, values: { ...r.values, [field]: value } } : r)))}
                onRemove={(nos) => setRows((rs) => rs.filter((r) => !nos.includes(r.rowNo)))}
              />
              <Card className="sticky bottom-4 z-20 shadow-pop">
                <div className="flex flex-wrap items-center gap-3 px-card py-3">
                  <p className="text-sm text-fg" aria-live="polite">{bad ? `${bad} rows with errors will be skipped.` : "Every row is ready."}</p>
                  <div className="ml-auto flex gap-3">
                    <Button type="button" variant="outline" size="lg" shape="pill" onClick={() => go(1)}>
                      Back
                    </Button>
                    <Button type="submit" size="lg" shape="pill" disabled={!good} loading={importer.isPending}>
                      Create {good} {good === 1 ? "Account" : "Accounts"} <ArrowRight aria-hidden />
                    </Button>
                  </div>
                </div>
              </Card>
            </>
          )}
        </motion.div>
      </AnimatePresence>
    </form>
  );
}
