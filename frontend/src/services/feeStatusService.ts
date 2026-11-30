/**
 * Fee status for other modules (Exams: "hold results for unpaid fees"):
 * does a student have money past its due date? Read from the finance store,
 * where automation flags defaulters.
 */
import { getFinanceFacts } from "@/services/financeStore";

export function hasDues(studentId: string): boolean {
  return getFinanceFacts().hasDues(studentId);
}

export const feeStatusService = { hasDues };
