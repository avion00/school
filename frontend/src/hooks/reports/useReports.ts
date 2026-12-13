/**
 * Query hooks for Reports, all under ["reports"]. Schedule changes also refresh
 * the Attendance, Finance and Communication pages that show the same schedules.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { reportService } from "@/services/reportService";
import type { BuilderSpec, CertificateOptions, CertificateTemplate, CertificateType, DownloadRecord, FilterValues, LibraryData, OverviewQuery, ScheduleInput, SharedReport } from "@/types/reports";

export const reportKeys = {
  all: ["reports"] as const,
  q: (...parts: unknown[]) => ["reports", ...parts] as const,
};

export function refreshReports(qc: QueryClient) {
  void qc.invalidateQueries({ queryKey: reportKeys.all });
}

const refreshSchedules = (qc: QueryClient) => {
  refreshReports(qc);
  void qc.invalidateQueries({ queryKey: ["attendance", "reports"] });
  void qc.invalidateQueries({ queryKey: ["finance"] });
  void qc.invalidateQueries({ queryKey: ["comm"] });
};

const STALE = 30_000;

function useWrite<A, R>(fn: (args: A) => Promise<R>, refresh: (qc: QueryClient) => void = refreshReports) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onError: (error: Error) => {
      toast.error(error.message || "That didn't work. Try again.");
    },
    onSettled: () => refresh(qc),
  });
}

export const useReportReference = () => useQuery({ queryKey: reportKeys.q("reference"), queryFn: reportService.getReference, staleTime: 5 * 60_000 });

/** The previous tab or period stays on screen until the new one arrives. */
export const useOverview = (query: OverviewQuery) =>
  useQuery({ queryKey: reportKeys.q("overview", query), queryFn: () => reportService.getOverview(query), placeholderData: keepPreviousData, staleTime: STALE });

export const useLibrary = () => useQuery({ queryKey: reportKeys.q("library"), queryFn: reportService.getLibrary, staleTime: STALE });

export function useToggleFavorite() {
  const qc = useQueryClient();
  const key = reportKeys.q("library");
  return useMutation({
    mutationFn: reportService.toggleFavorite,
    onMutate: async (id: string) => {
      await qc.cancelQueries({ queryKey: key });
      const before = qc.getQueryData<LibraryData>(key);
      if (before) qc.setQueryData<LibraryData>(key, { reports: before.reports.map((r) => (r.id === id ? { ...r, favorite: !r.favorite } : r)) });
      return { before };
    },
    onError: (_e, _id, context) => {
      if (context?.before) qc.setQueryData(key, context.before);
      toast.error("Couldn't update your favorites.");
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: key }),
  });
}

/** The reports a plain-words search finds (kept while the same words stay in the address bar). */
export const useAskResult = (text: string) => useQuery({ queryKey: reportKeys.q("ask", text), queryFn: () => reportService.ask(text), enabled: text.trim() !== "", staleTime: STALE });

export const useDescribeReport = () => useMutation({ mutationFn: reportService.describe });

export const useReportInfo = (reportId: string) => useQuery({ queryKey: reportKeys.q("info", reportId), queryFn: () => reportService.getDefinition(reportId), staleTime: STALE });

export const useRunReport = (reportId: string, filters: FilterValues, enabled = true) =>
  useQuery({ queryKey: reportKeys.q("run", reportId, filters), queryFn: () => reportService.run(reportId, filters), placeholderData: keepPreviousData, staleTime: STALE, enabled, retry: false });

export const useMonthlyPack = () => useQuery({ queryKey: reportKeys.q("pack"), queryFn: reportService.getPack, staleTime: STALE });
export const useSavePack = () => useWrite(reportService.savePack);
export const useBuildPack = () => useMutation({ mutationFn: (month?: string) => reportService.buildPack(month), onError: () => void toast.error("Couldn't prepare the pack.") });

export const useSavedReports = () => useQuery({ queryKey: reportKeys.q("saved"), queryFn: reportService.getSaved, staleTime: STALE });
export const useSavedReport = (id: string | undefined) => useQuery({ queryKey: reportKeys.q("saved", id), queryFn: () => reportService.getSavedById(id ?? ""), enabled: Boolean(id) });
export const useSaveReport = () => useWrite(reportService.saveReport);
export const useDeleteSaved = () => useWrite(reportService.deleteSaved, refreshSchedules);

/** Call with a debounced spec; the earlier preview stays until the new one is ready. */
export const useBuilderPreview = (spec: BuilderSpec) =>
  useQuery({ queryKey: reportKeys.q("builder", spec), queryFn: () => reportService.previewBuilder(spec), placeholderData: keepPreviousData, staleTime: STALE });

export const useSchedules = () => useQuery({ queryKey: reportKeys.q("schedules"), queryFn: reportService.getSchedules, staleTime: STALE });
export const useSaveSchedule = () => useWrite((input: ScheduleInput) => reportService.saveSchedule(input), refreshSchedules);
export const useToggleSchedule = () => useWrite(({ id, enabled }: { id: string; enabled: boolean }) => reportService.toggleSchedule(id, enabled), refreshSchedules);
export const useRunSchedule = () => useWrite(reportService.runSchedule, refreshSchedules);
export const useDeleteSchedule = () => useWrite(reportService.deleteSchedule, refreshSchedules);

export const useShares = () => useQuery({ queryKey: reportKeys.q("shares"), queryFn: reportService.getShares, staleTime: STALE });
export const useShareReport = () => useWrite((input: Pick<SharedReport, "name" | "reportId" | "filters" | "sharedWith">) => reportService.share(input));
export const useDownloads = () => useQuery({ queryKey: reportKeys.q("downloads"), queryFn: reportService.getDownloads, staleTime: STALE });
/** Prepare a downloaded report again, with the same choices. */
export const useRedownload = () =>
  useMutation({ mutationFn: (d: DownloadRecord) => reportService.run(d.reportId, d.filters), onError: (e: Error) => void toast.error(e.message || "Couldn't prepare the file.") });
export const useRecordDownload = () => useWrite(reportService.recordDownload);

export const useCertificateOverview = () => useQuery({ queryKey: reportKeys.q("certificates", "overview"), queryFn: reportService.getCertificateOverview, staleTime: STALE });
export const useCertificatePeople = (type: CertificateType, classId: string) =>
  useQuery({ queryKey: reportKeys.q("certificates", "people", type, classId), queryFn: () => reportService.getCertificatePeople(type, classId), placeholderData: keepPreviousData, staleTime: STALE });
export const useIssueCertificates = () => useWrite(({ type, ids, options }: { type: CertificateType; ids: string[]; options: CertificateOptions }) => reportService.issueCertificates(type, ids, options));
export const useRegister = (enabled: boolean) => useQuery({ queryKey: reportKeys.q("certificates", "register"), queryFn: reportService.getRegister, enabled, staleTime: STALE });
export const useReprint = () => useWrite(reportService.reprint);

/* Letter templates */
export const useLetterTemplates = () => useQuery({ queryKey: reportKeys.q("templates"), queryFn: reportService.getTemplates, staleTime: STALE });
export const useLetterTemplate = (id: string | undefined) =>
  useQuery({ queryKey: reportKeys.q("templates", id ?? "new"), queryFn: () => reportService.getTemplate(id!), enabled: Boolean(id), staleTime: STALE });
export const useTemplatePeople = (who: CertificateTemplate["who"], classId: string) =>
  useQuery({ queryKey: reportKeys.q("templates", "people", who, classId), queryFn: () => reportService.getTemplatePeople({ who, classId }), placeholderData: keepPreviousData, staleTime: STALE });
export const useSaveTemplate = () => useWrite(reportService.saveTemplate);
export const useDuplicateTemplate = () => useWrite(reportService.duplicateTemplate);
export const useSetTemplateStatus = () => useWrite(reportService.setTemplateStatus);
export const useDeleteTemplate = () => useWrite(reportService.deleteTemplate);
export const useRestoreTemplate = () => useWrite(reportService.restoreTemplate);
