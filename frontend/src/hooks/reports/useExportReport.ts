/**
 * The one way a report leaves the screen: PDF through the print window, Excel
 * and CSV through the shared export utility. Each download is remembered.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { useRecordDownload } from "@/hooks/reports/useReports";
import { usePrint } from "@/hooks/usePrint";
import { downloadTable } from "@/lib/exportTable";
import { estimateBytes, fileNameOf, toExportTable } from "@/lib/reports/exporting";
import type { ReportFormat, ReportResult } from "@/types/reports";
import { auditService } from "@/services/auditService";

const DONE_MS = 1600;

export function useExportReport() {
  const { printing, print } = usePrint();
  const record = useRecordDownload();
  const [sheets, setSheets] = useState<ReportResult[]>([]);
  const [status, setStatus] = useState<"idle" | "working" | "done">("idle");
  const timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const finish = useCallback(() => {
    setStatus("done");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setStatus("idle"), DONE_MS);
  }, []);

  const printReports = useCallback(
    (results: ReportResult[]) => {
      setSheets(results);
      for (const r of results) auditService.logExport({ module: "reports", kind: "print", what: `Report printed: ${r.title}`, rows: r.rows.length });
      print();
    },
    [print],
  );

  const exportAs = useCallback(
    async (result: ReportResult, format: ReportFormat) => {
      setStatus("working");
      try {
        if (format === "pdf") {
          printReports([result]);
          toast.success("PDF ready.", { description: "Choose “Save as PDF” in the print window." });
        } else {
          await downloadTable(toExportTable(result), format);
          auditService.logExport({ module: "reports", what: `Report exported: ${result.title}`, rows: result.rows.length });
          toast.success("Downloaded.", { description: `${fileNameOf(result, format)} · ${result.rows.length} records` });
        }
        record.mutate({ fileName: fileNameOf(result, format), reportId: result.reportId, filters: result.filters, format, sizeBytes: estimateBytes(result) });
        finish();
      } catch {
        setStatus("idle");
        toast.error("Couldn't create the file.");
      }
    },
    [finish, printReports, record],
  );

  return { exportAs, printReports, printing, sheets, status };
}
