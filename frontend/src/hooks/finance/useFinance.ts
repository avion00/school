import { useSyncExternalStore } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { aiService } from "@/services/aiService";
import { financeService, type AuditQuery, type CategoryInput, type ConcessionInput, type DefaulterQuery, type MatchTab } from "@/services/financeService";
import { getSession } from "@/services/accessSession";
import { currentUser, getFinanceRole, subscribeFinanceRole } from "@/services/financeStore";
import type {
  AgingBucketId,
  ApprovalKind,
  ApprovalRequest,
  BankStatementRow,
  CollectRequest,
  ExpenseInput,
  FinanceReportConfig,
  FinanceScheduledReport,
  FinanceSettings,
  Paisa,
  PaymentsQuery,
  ReminderLog,
  StructureChange,
} from "@/types/finance";

/**
 * Query keys. Everything is under ["finance"]. Every write refreshes finance
 * and the views that show fee figures (students, dashboard, exam results).
 */
export const financeKeys = {
  all: ["finance"] as const,
  q: (...parts: unknown[]) => ["finance", ...parts] as const,
};

export function refreshFinance(qc: QueryClient) {
  for (const queryKey of [["finance"], ["students"], ["dashboard"], ["exams"]]) void qc.invalidateQueries({ queryKey });
}

/** A write: refreshes on success or failure, and shows the service's reason if it refuses. */
function useWrite<A, R>(fn: (args: A) => Promise<R>, { quiet }: { quiet?: boolean } = {}) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onError: (error: Error) => {
      if (!quiet) toast.error(error.message || "That didn't work. Try again.");
    },
    onSettled: () => refreshFinance(qc),
  });
}

const STALE = 15_000;

function useRead<T>(key: readonly unknown[], queryFn: () => Promise<T>, enabled = true) {
  return useQuery({ queryKey: key, queryFn, staleTime: STALE, enabled, placeholderData: keepPreviousData });
}

/** The current user as Finance sees them (the dev panel switches users). */
export function useFinanceRole() {
  useSyncExternalStore(subscribeFinanceRole, getSession, getSession);
  return { role: getFinanceRole(), user: currentUser() };
}

/* ── Reads ────────────────────────────────────────────────────────────── */

export const useFinanceReference = () => useRead(financeKeys.q("reference"), financeService.getReference);
export const useFinanceHub = () => useRead(financeKeys.q("hub"), financeService.getHub);
export const useCollectionSeries = (range: "6M" | "3M" | "1M") => useRead(financeKeys.q("series", range), () => financeService.getCollectionSeries(range));
export const useTodayCollection = () => useRead(financeKeys.q("today"), financeService.getTodayCollection);
export const useMethodShares = () => useRead(financeKeys.q("methods"), financeService.getMethodShares);
export const useApprovalCounts = () => useRead(financeKeys.q("approval-counts"), financeService.getApprovalCounts);
export const useAutomationSummary = () => useRead(financeKeys.q("automation"), financeService.getAutomationSummary);
export const useStructure = () => useRead(financeKeys.q("structure"), financeService.getStructure);
export const useStructurePreview = (changes: StructureChange[]) => useRead(financeKeys.q("structure-preview", changes), () => financeService.previewStructureChange(changes), changes.length > 0);
export const useAssignments = (sectionId: string, enabled = true) => useRead(financeKeys.q("assignments", sectionId), () => financeService.getAssignments(sectionId), enabled && Boolean(sectionId));
export const useAssignment = (studentId: string) => useRead(financeKeys.q("assignment", studentId), () => financeService.getAssignment(studentId), Boolean(studentId));
export const useConcessionRules = () => useRead(financeKeys.q("rules"), financeService.getConcessionRules);
export const useScholarships = () => useRead(financeKeys.q("scholarships"), financeService.getScholarships);
export const useInvoicePreview = (month?: string, enabled = true) => useRead(financeKeys.q("invoice-preview", month ?? "next"), () => financeService.getInvoicePreview(month), enabled);
export const useConcessionPreview = (studentIds: string[], percent: number, enabled: boolean) =>
  useRead(financeKeys.q("concession-preview", studentIds, percent), () => financeService.previewConcession({ studentIds, percent }), enabled);
export const useStudentSearch = (query: string, limit?: number) => useRead(financeKeys.q("search", query, limit ?? 8), () => financeService.searchStudents(query, limit));
export const useRecentStudents = () => useRead(financeKeys.q("recent"), financeService.getRecentStudents);
export const useFeeSheet = (studentId: string) =>
  useQuery({ queryKey: financeKeys.q("sheet", studentId), queryFn: () => financeService.getFeeSheet(studentId), staleTime: 0, enabled: Boolean(studentId) });
export const usePaymentsStats = () => useRead(financeKeys.q("payments-stats"), financeService.getPaymentsStats);
export const usePayments = (q: PaymentsQuery) => useRead(financeKeys.q("payments", q), () => financeService.getPayments(q));
export const useReceipt = (id: string) => useRead(financeKeys.q("receipt", id), () => financeService.getReceipt(id), Boolean(id));
export const useInvoice = (id: string) => useRead(financeKeys.q("invoice", id), () => financeService.getInvoice(id), Boolean(id));
export const useRefundable = (id: string) => useRead(financeKeys.q("refundable", id), () => financeService.getRefundable(id), Boolean(id));
export const useApprovals = (kinds: ApprovalKind[], status: ApprovalRequest["status"] | "all" = "pending") =>
  useRead(financeKeys.q("approvals", kinds, status), () => financeService.getApprovals(kinds, status));
export const useDuesSummary = () => useRead(financeKeys.q("dues"), financeService.getDuesSummary);
export const useDefaulters = (q: DefaulterQuery) => useRead(financeKeys.q("defaulters", q), () => financeService.getDefaulters(q));
export const useLateFeePreview = () => useRead(financeKeys.q("late-fees"), financeService.getLateFeePreview);
export const useReconciliation = () => useRead(financeKeys.q("reconciliation"), financeService.getReconciliation);
export const useTransactions = (tab: MatchTab) => useRead(financeKeys.q("transactions", tab), () => financeService.getTransactions(tab));
export const useCashDay = () => useRead(financeKeys.q("cash-day"), () => financeService.getCashDay());
export const useExpenses = (month: string) => useRead(financeKeys.q("expenses", month), () => financeService.getExpenses(month));
export const useIncomeExpense = () => useRead(financeKeys.q("income-expense"), financeService.getIncomeExpense);
export const useReport = (config: FinanceReportConfig) => useRead(financeKeys.q("report", config), () => financeService.buildReport(config));
export const useFinanceScheduledReports = () => useRead(financeKeys.q("scheduled"), financeService.getScheduledReports);
export const useFinanceSettings = () => useQuery({ queryKey: financeKeys.q("settings"), queryFn: financeService.getSettings, staleTime: STALE });
export const useFinanceAudit = (q: AuditQuery) => useRead(financeKeys.q("audit", q), () => financeService.getAudit(q));
export const useFinanceInsights = () => useRead(financeKeys.q("insights"), () => aiService.getFinanceInsights());

/* ── Writes ───────────────────────────────────────────────────────────── */

export const useLastYearChanges = () => useWrite((_: void) => financeService.getLastYearChanges());
export const useApplyStructure = () => useWrite((changes: StructureChange[]) => financeService.applyStructureChange(changes));
export const useSaveCategory = () => useWrite((input: CategoryInput) => financeService.saveCategory(input));
export const useArchiveCategory = () => useWrite((id: string) => financeService.archiveCategory(id));
export const useOptionalFees = () => useWrite((input: { studentIds: string[]; categoryId: string; add: boolean }) => financeService.updateOptionalFees(input));
export const useApplyConcession = () => useWrite((input: ConcessionInput) => financeService.applyConcession(input));
export const useRemoveConcessions = () => useWrite((ids: string[]) => financeService.removeConcessions(ids));
export const usePreviewRule = () => useWrite((a: { id: string; enabled: boolean }) => financeService.previewRule(a.id, a.enabled));
export const useSetRule = () => useWrite((a: { id: string; enabled: boolean }) => financeService.setRuleEnabled(a.id, a.enabled));
export const useAddRule = () => useWrite((input: { name: string; percent: number; classId: string }) => financeService.addRule(input));
export const useGenerateInvoices = () => useWrite((month: string) => financeService.generateInvoices(month));
export const useConfirmPayment = () => useWrite((req: CollectRequest) => financeService.confirmPayment(req), { quiet: true });
export const useWaiveLateFee = () => useWrite((a: { studentId: string; lineId: string; reason: string }) => financeService.waiveLateFee(a.studentId, a.lineId, a.reason));
export const useSendReceipt = () => useWrite((id: string) => financeService.sendReceipt(id));
export const useExportPayments = () => useWrite((q: PaymentsQuery) => financeService.exportPayments(q));
export const useRequestVoid = () => useWrite((a: { receiptId: string; reason: string }) => financeService.requestVoid(a.receiptId, a.reason));
export const useRequestRefund = () => useWrite((a: { receiptId: string; amount: Paisa; reason: string }) => financeService.requestRefund(a.receiptId, a.amount, a.reason));
export const useDecideApproval = () => useWrite((a: { id: string; approve: boolean }) => financeService.decideApproval(a.id, a.approve));
export const useSendReminders = () => useWrite((a: { studentIds: string[]; channel?: ReminderLog["channel"] }) => financeService.sendReminders(a.studentIds, a.channel));
export const useSendAllReminders = () => useWrite((bucket: AgingBucketId | "all") => financeService.sendAllReminders(bucket));
export const useSavePromise = () => useWrite((input: { studentId: string; date: string; amount: Paisa; note: string }) => financeService.savePromise(input));
export const useCreatePlan = () => useWrite((input: { studentId: string; count: number; firstDue: string }) => financeService.createPlan(input));
export const useScheduleLateFees = () => useWrite((waived: string[]) => financeService.scheduleLateFees(waived));
export const useCancelLateFees = () => useWrite((_: void) => financeService.cancelLateFeeRun());
export const useRunLateFees = () => useWrite((_: void) => financeService.runLateFees());
export const useConfirmMatch = () => useWrite((a: { txnId: string; studentId?: string }) => financeService.confirmMatch(a.txnId, a.studentId));
export const useConfirmMatches = () => useWrite((ids: string[]) => financeService.confirmMatches(ids));
export const useUploadStatement = () => useWrite((a: { fileName: string; rows: BankStatementRow[] }) => financeService.uploadStatement(a.fileName, a.rows));
export const useCloseDay = () => useWrite((input: { counted: Paisa; note: string; expected: Paisa }) => financeService.closeDay(input));
export const useRecordExpense = () => useWrite((input: ExpenseInput) => financeService.recordExpense(input));
export const useSubmitDraft = () => useWrite((a: { id: string; patch: Omit<ExpenseInput, "recurring"> }) => financeService.submitDraft(a.id, a.patch));
export const useDiscardDraft = () => useWrite((id: string) => financeService.discardDraft(id));
export const useToggleRecurring = () => useWrite((id: string) => financeService.toggleRecurring(id));
export const useGenerateFinanceReport = () => useWrite((config: FinanceReportConfig) => financeService.generateReport(config));
export const useToggleFinanceReport = () => useWrite((id: string) => financeService.toggleScheduledReport(id));
export const useRunFinanceReport = () => useWrite((id: string) => financeService.runScheduledReport(id));
export const useDeleteFinanceReport = () => useWrite((id: string) => financeService.deleteScheduledReport(id));
export const useSaveFinanceReport = () => useWrite((input: Omit<FinanceScheduledReport, "id"> & { id?: string }) => financeService.saveScheduledReport(input));
export const useSaveFinanceSettings = () => useWrite((next: FinanceSettings) => financeService.saveSettings(next));
export const useResetFinanceSettings = () => useWrite((_: void) => financeService.resetSettings());
