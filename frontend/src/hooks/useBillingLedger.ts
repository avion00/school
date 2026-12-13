/** Invoices, payments and the school's own billing page. Answers follow the billing store. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";

import { ledgerService, type DraftInput, type RecordPaymentInput } from "@/services/platform/billingLedger";
import { billingVersion, subscribeBilling } from "@/services/platform/billingStore";
import { platformVersion, subscribePlatform } from "@/services/platform/platformStore";
import type { Paisa } from "@/types/finance";
import type { GatewayId } from "@/services/payments";

const root = ["platform", "billing", "ledger"] as const;

function useVersion() {
  const b = useSyncExternalStore(subscribeBilling, billingVersion, billingVersion);
  const p = useSyncExternalStore(subscribePlatform, platformVersion, platformVersion);
  return `${b}.${p}`;
}

const keep = <T,>(previous: T | undefined) => previous;
const later = <A extends unknown[], R>(fn: (...a: A) => R) => async (...a: A) => fn(...a);

export function useInvoices() {
  const v = useVersion();
  return useQuery({ queryKey: [...root, "invoices", v], queryFn: later(ledgerService.invoices), placeholderData: keep });
}

export function useInvoiceDetail(id: string) {
  const v = useVersion();
  return useQuery({ queryKey: [...root, "invoice", id, v], queryFn: later(() => ledgerService.invoice(id)), placeholderData: keep });
}

export function usePayments() {
  const v = useVersion();
  return useQuery({ queryKey: [...root, "payments", v], queryFn: later(ledgerService.payments), placeholderData: keep });
}

export function useStatement(schoolId: string | null) {
  const v = useVersion();
  return useQuery({ queryKey: [...root, "statement", schoolId, v], queryFn: later(() => ledgerService.statement(schoolId!)), enabled: !!schoolId, placeholderData: keep });
}

export function useSchoolBilling(enabled = true) {
  const v = useVersion();
  return useQuery({ queryKey: [...root, "school", v], queryFn: later(() => ledgerService.school()), enabled, placeholderData: keep });
}

export function useSchoolUpgradePreview(planId: string | null) {
  const v = useVersion();
  return useQuery({ queryKey: [...root, "school-preview", planId, v], queryFn: later(() => ledgerService.schoolUpgradePreview(planId!)), enabled: !!planId, placeholderData: keep, retry: false });
}

export function useLedgerActions() {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ["platform"] });
  const m = <A, R>(fn: (a: A) => R | Promise<R>) => ({ mutationFn: async (a: A) => fn(a), onSuccess: refresh });
  return {
    saveDraft: useMutation(m((a: { id: string | null; input: DraftInput }) => ledgerService.saveDraft(a.id, a.input))),
    createAndIssue: useMutation(m(ledgerService.createAndIssue)),
    issueDraft: useMutation(m(ledgerService.issueDraft)),
    deleteDraft: useMutation(m(ledgerService.deleteDraft)),
    send: useMutation(m((a: { id: string; channels: ("email" | "sms")[] }) => ledgerService.send(a.id, a.channels))),
    voidInvoice: useMutation(m((a: { id: string; reason: string }) => ledgerService.void(a.id, a.reason))),
    creditNote: useMutation(m((a: { id: string; amount: Paisa; reason: string }) => ledgerService.creditNote(a.id, a.amount, a.reason))),
    recordPayment: useMutation(m((a: RecordPaymentInput) => ledgerService.recordPayment(a))),
    verifyPayment: useMutation(m(ledgerService.verifyPayment)),
    rejectPayment: useMutation(m((a: { id: string; reason: string }) => ledgerService.rejectPayment(a.id, a.reason))),
    refundPayment: useMutation(m((a: { id: string; amount: Paisa; reason: string }) => ledgerService.refundPayment(a.id, a.amount, a.reason))),
    reallocate: useMutation(m((a: { id: string; invoiceIds: string[] }) => ledgerService.reallocate(a.id, a.invoiceIds))),
  };
}

export function useSchoolBillingActions() {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ["platform"] });
  const m = <A, R>(fn: (a: A) => R | Promise<R>) => ({ mutationFn: async (a: A) => fn(a), onSuccess: refresh });
  return {
    requestUpgrade: useMutation(m((a: { planId: string; note: string }) => ledgerService.requestUpgrade(a.planId, a.note))),
    upgrade: useMutation(m(ledgerService.schoolUpgrade)),
    buyAddOn: useMutation(m((a: { addOnId: string; qty: number }) => ledgerService.schoolBuyAddOn(a.addOnId, a.qty))),
    startGateway: useMutation(m((a: { invoiceIds: string[]; method: GatewayId; idempotencyKey: string }) => ledgerService.startGatewayPayment(a))),
    confirmGateway: useMutation(m(ledgerService.confirmGatewayPayment)),
    submitBankSlip: useMutation(m((a: Parameters<typeof ledgerService.submitBankSlip>[0]) => ledgerService.submitBankSlip(a))),
  };
}
