/** Plans & Billing queries and writes. Answers follow the billing and platform stores. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";

import { billingService, type BillingPeriod, type PlanChangeInput } from "@/services/platform/billingService";
import { billingVersion, subscribeBilling } from "@/services/platform/billingStore";
import { platformVersion, subscribePlatform } from "@/services/platform/platformStore";

const keys = { all: ["platform", "billing"] as const };

function useBillingVersion() {
  const b = useSyncExternalStore(subscribeBilling, billingVersion, billingVersion);
  const p = useSyncExternalStore(subscribePlatform, platformVersion, platformVersion);
  return `${b}.${p}`;
}

const keep = <T,>(previous: T | undefined) => previous;

export function useBillingOverview(period: BillingPeriod) {
  const v = useBillingVersion();
  return useQuery({ queryKey: [...keys.all, "overview", period, v], queryFn: () => billingService.getOverview(period), placeholderData: keep });
}

export function useBillingPlans() {
  const v = useBillingVersion();
  return useQuery({ queryKey: [...keys.all, "plans", v], queryFn: billingService.getPlans, placeholderData: keep });
}

export function useBillingPlan(id: string | null) {
  const v = useBillingVersion();
  return useQuery({ queryKey: [...keys.all, "plan", id, v], queryFn: () => billingService.getPlan(id!), enabled: !!id, placeholderData: keep });
}

export function useAddOns() {
  const v = useBillingVersion();
  return useQuery({ queryKey: [...keys.all, "add-ons", v], queryFn: billingService.getAddOns, placeholderData: keep });
}

export function useSubscriptions() {
  const v = useBillingVersion();
  return useQuery({ queryKey: [...keys.all, "subscriptions", v], queryFn: billingService.getSubscriptions, placeholderData: keep });
}

export function useSubscription(id: string) {
  const v = useBillingVersion();
  return useQuery({ queryKey: [...keys.all, "subscription", id, v], queryFn: () => billingService.getSubscription(id), placeholderData: keep });
}

export function usePlanChangePreview(input: PlanChangeInput | null) {
  const v = useBillingVersion();
  return useQuery({ queryKey: [...keys.all, "preview", input, v], queryFn: () => billingService.previewPlanChange(input!), enabled: !!input, placeholderData: keep });
}

export function useBillingActions() {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["platform"] });
  const m = <A, R>(fn: (a: A) => Promise<R>) => ({ mutationFn: fn, onSuccess: refresh });
  return {
    changePlan: useMutation(m(billingService.changePlan)),
    setAddOn: useMutation(m(billingService.setAddOn)),
    applyDiscount: useMutation(m(billingService.applyDiscount)),
    setPriceOverride: useMutation(m(billingService.setPriceOverride)),
    extendTrial: useMutation(m(billingService.extendTrial)),
    cancel: useMutation(m(billingService.cancel)),
    resume: useMutation(m(billingService.resume)),
    setAutoRenew: useMutation(m(billingService.setAutoRenew)),
    suspend: useMutation(m(billingService.suspend)),
    reactivate: useMutation(m(billingService.reactivate)),
    savePlan: useMutation(m(billingService.savePlan)),
    setPlanStatus: useMutation(m(billingService.setPlanStatus)),
    removePlan: useMutation(m(billingService.removePlan)),
    saveAddOn: useMutation(m(billingService.saveAddOn)),
    sendReminder: useMutation(m(billingService.sendReminder)),
  };
}
