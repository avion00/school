/**
 * Change a school's plan or billing cycle: pick, see the proration in plain
 * words, confirm. The school's modules and limits change at once.
 */
import { useEffect, useState } from "react";
import { ArrowRight, Check, Repeat } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { Drawer } from "@/components/ui/drawer";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { AmountRow, Money } from "@/components/platform/billing/BillingBits";
import { useBillingActions, useBillingPlans, usePlanChangePreview, useSubscription } from "@/hooks/useBilling";
import { MODULE_LABEL } from "@/lib/tenancy/modules";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { BillingCycle } from "@/types/billing";

const message = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");

export function ChangePlanDrawer({ subscriptionId, open, onOpenChange, initialPlanId }: { subscriptionId: string | null; open: boolean; onOpenChange: (open: boolean) => void; initialPlanId?: string }) {
  const sub = useSubscription(subscriptionId ?? "").data;
  const plans = useBillingPlans().data ?? [];
  const { changePlan } = useBillingActions();
  const [planId, setPlanId] = useState("");
  const [cycle, setCycle] = useState<BillingCycle>("yearly");
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (open && sub) {
      setPlanId(initialPlanId ?? sub.planId);
      setCycle(sub.cycle);
    }
    // Only when the drawer opens or the subscription changes.
  }, [open, sub?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const unchanged = !sub || (planId === sub.planId && cycle === sub.cycle);
  const preview = usePlanChangePreview(open && sub && planId && !unchanged ? { subscriptionId: sub.id, planId, cycle } : null);
  const p = preview.data;
  const choices = plans.filter(({ plan }) => plan.status === "active" || plan.id === sub?.planId || plan.id === planId);
  const chosen = plans.find((x) => x.plan.id === planId)?.plan;
  const offersMonthly = !!chosen?.pricing.monthlyPrice;

  const apply = () => {
    if (!sub) return;
    changePlan.mutate(
      { subscriptionId: sub.id, planId, cycle },
      {
        onSuccess: () => {
          setConfirming(false);
          onOpenChange(false);
          toast.success(`${sub.schoolName} is now on ${chosen?.name ?? "the new plan"}.`);
        },
        onError: (e) => toast.error(message(e)),
      },
    );
  };

  return (
    <>
      <Drawer
        open={open}
        onOpenChange={onOpenChange}
        title="Change plan"
        description={sub ? `${sub.schoolName} · on ${sub.planName}, ${sub.cycle}` : undefined}
        widthClassName="sm:max-w-lg"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="outline" shape="pill" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button shape="pill" disabled={unchanged || !p || p.custom} onClick={() => setConfirming(true)}>
              Review change
              <ArrowRight aria-hidden />
            </Button>
          </div>
        }
      >
        {!sub ? (
          <div className="p-5">
            <Skeleton className="h-64 w-full rounded-tile" />
          </div>
        ) : (
          <div className="space-y-5 p-5">
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-fg">Plan</legend>
              <div className="grid gap-2" role="radiogroup" aria-label="Plan">
                {choices.map(({ plan }) => {
                  const selected = plan.id === planId;
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => {
                        setPlanId(plan.id);
                        if (!plan.pricing.monthlyPrice) setCycle("yearly");
                      }}
                      className={cn(
                        "flex items-center justify-between gap-3 rounded-tile border px-4 py-3 text-left transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                        selected ? "border-primary bg-primary-soft/50" : "border-border bg-surface hover:bg-surface-muted",
                      )}
                    >
                      <span className="min-w-0">
                        <span className="flex items-center gap-2 text-sm font-medium text-fg">
                          {plan.name}
                          {plan.id === sub.planId && <StatusChip tone="neutral">Current</StatusChip>}
                        </span>
                        <span className="block truncate text-xs text-fg-muted">{plan.tagline}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2 text-sm tabular text-fg">
                        {plan.pricing.yearlyPrice === null ? "Custom" : `${formatMoney(plan.pricing.yearlyPrice)}/yr`}
                        {selected && <Check aria-hidden className="h-4 w-4 text-primary" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div>
              <p className="mb-2 text-sm font-medium text-fg">Billing cycle</p>
              <SegmentedControl
                ariaLabel="Billing cycle"
                semantics="radio"
                value={cycle}
                onChange={(v) => setCycle(v as BillingCycle)}
                options={[
                  { value: "yearly", label: "Yearly" },
                  { value: "monthly", label: "Monthly", disabled: !offersMonthly },
                ]}
              />
              {!offersMonthly && <p className="mt-1.5 text-xs text-fg-muted">{chosen?.name ?? "This plan"} is sold yearly only.</p>}
            </div>

            {unchanged ? (
              <p className="text-sm text-fg-muted">Choose another plan or cycle to see what changes.</p>
            ) : !p ? (
              <Skeleton className="h-40 w-full rounded-tile" />
            ) : p.custom ? (
              <Callout tone="info" title="Priced per school">
                {chosen?.name} has no list price. Set the school's yearly price on its subscription first.
              </Callout>
            ) : (
              <div className="space-y-4">
                <div className="rounded-tile border border-border bg-surface-muted/50 p-4">
                  <p className="mb-3 text-xs font-medium uppercase tracking-wide text-fg-muted">What changes today</p>
                  {p.proration ? (
                    <div className="space-y-2">
                      {p.proration.lines.map((l) => (
                        <AmountRow key={l.label} label={l.label} amount={<Money amount={l.amount} />} tone={l.amount < 0 ? "success" : undefined} />
                      ))}
                      <div className="border-t border-border pt-2">
                        <AmountRow strong label={p.proration.net >= 0 ? "Due now (before VAT)" : "Credit to the next invoice"} amount={<Money amount={Math.abs(p.proration.net)} />} />
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-fg">Nothing to pay now: the school is on a trial. The trial becomes active when its first invoice is paid.</p>
                  )}
                </div>
                <AmountRow label={`From the next renewal, per ${cycle === "yearly" ? "year" : "month"}`} amount={<Money amount={p.to.periodPrice} />} />
                {(p.gains.length > 0 || p.loses.length > 0) && (
                  <div className="flex flex-wrap gap-1.5">
                    {p.gains.map((m) => (
                      <StatusChip key={m} tone="success">+ {MODULE_LABEL[m]}</StatusChip>
                    ))}
                    {p.loses.map((m) => (
                      <StatusChip key={m} tone="danger">− {MODULE_LABEL[m]}</StatusChip>
                    ))}
                  </div>
                )}
                {p.over.length > 0 && (
                  <Callout tone="warning" title="Over the new plan's limits">
                    {p.over.map((i) => `${i.label}: ${i.used.toLocaleString("en-IN")} of ${i.limit.toLocaleString("en-IN")}`).join(" · ")}. Nothing is removed, but the school can't add more until it's under the limit.
                  </Callout>
                )}
              </div>
            )}
          </div>
        )}
      </Drawer>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        icon={Repeat}
        title={`Move ${sub?.schoolName ?? "the school"} to ${chosen?.name ?? "the new plan"}?`}
        description={
          p?.proration
            ? `${p.proration.net >= 0 ? `${formatMoney(p.proration.net)} is due now` : `${formatMoney(-p.proration.net)} is credited to the next invoice`}. Modules and limits change for the school straight away.`
            : "Modules and limits change for the school straight away."
        }
        confirmLabel="Change plan"
        loading={changePlan.isPending}
        onConfirm={apply}
      />
    </>
  );
}
