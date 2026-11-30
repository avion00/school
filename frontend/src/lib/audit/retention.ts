/**
 * How long entries stay in the everyday log. Older ones are archived, never
 * removed, so the chain can still be checked end to end.
 */
import type { AuditEntry } from "@/types/access";

export const MIN_AUDIT_DAYS = 365;
export const FINANCE_AUDIT_YEARS = 5;

export const retentionDaysFor = (module: AuditEntry["module"], schoolDays: number) => Math.max(MIN_AUDIT_DAYS, module === "fees" ? FINANCE_AUDIT_YEARS * 365 : schoolDays);

export function isArchived(entry: Pick<AuditEntry, "at" | "module">, now: string, schoolDays: number): boolean {
  const age = (new Date(now.slice(0, 10)).getTime() - new Date(entry.at.slice(0, 10)).getTime()) / 86_400_000;
  return age > retentionDaysFor(entry.module, schoolDays);
}
