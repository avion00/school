/** A plan as a pricing card: price, limits, every module (left-out ones greyed) and features. */
import type { ReactNode } from "react";
import { Check, Minus } from "lucide-react";

import { Card } from "@/components/ui/card";
import { StatusChip } from "@/components/ui/StatusChip";
import { FEATURE_WORDS, limitText } from "@/components/platform/billing/meta";
import { planPeriodPrice } from "@/lib/billing/pricing";
import { formatMoney, formatNumber } from "@/lib/format";
import { MODULE_LABEL } from "@/lib/tenancy/modules";
import { cn } from "@/lib/utils";
import type { Plan, PlanFeatureKey } from "@/types/billing";
import { UNLIMITED } from "@/types/billing";
import { MODULE_KEYS } from "@/types/tenancy";

function Row({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <li className={cn("flex items-center gap-2 text-sm", on ? "text-fg" : "text-fg-muted/70")}>
      {on ? <Check aria-hidden className="h-4 w-4 shrink-0 text-primary" /> : <Minus aria-hidden className="h-4 w-4 shrink-0" />}
      <span className={cn(!on && "line-through decoration-fg-muted/40")}>{children}</span>
      <span className="sr-only">{on ? "included" : "not included"}</span>
    </li>
  );
}

export function PlanCard({ plan, subscribers, footer, className }: { plan: Plan; subscribers?: number; footer?: ReactNode; className?: string }) {
  const yearly = plan.pricing.yearlyPrice;
  const monthly = plan.pricing.monthlyPrice !== undefined ? planPeriodPrice(plan, "monthly") : null;
  const featured = !!plan.highlight && plan.status === "active";
  return (
    <Card className={cn("flex h-full flex-col p-card", featured && "ring-2 ring-primary/60", className)}>
      <div className="flex flex-1 flex-col gap-4">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-title font-semibold text-fg">{plan.name}</h3>
            <div className="flex flex-wrap gap-1.5">
              {featured && (
                <StatusChip tone="brand" appearance="solid">
                  {plan.highlight}
                </StatusChip>
              )}
              {plan.status !== "active" && <StatusChip tone="neutral">{plan.status === "hidden" ? "Hidden from the public list" : "Archived"}</StatusChip>}
            </div>
          </div>
          <p className="mt-1 text-sm text-fg-muted">{plan.tagline}</p>
        </div>

        <div>
          {yearly === null ? (
            <p className="text-2xl font-semibold tracking-tight text-fg">Custom price</p>
          ) : (
            <p className="flex items-baseline gap-1.5">
              <span className="text-3xl font-semibold tracking-tight text-fg tabular">{formatMoney(yearly)}</span>
              <span className="text-sm text-fg-muted">/ year</span>
            </p>
          )}
          <p className="mt-0.5 text-xs text-fg-muted">
            {monthly !== null ? `or ${formatMoney(monthly)} / month` : yearly === null ? "Agreed per school" : "Yearly only"}
            {plan.pricing.setupFee ? ` · setup ${formatMoney(plan.pricing.setupFee)}` : ""}
          </p>
        </div>

        <dl className="grid grid-cols-3 gap-2 rounded-tile bg-surface-muted/60 p-3 text-center">
          <div>
            <dt className="text-2xs text-fg-muted">Students</dt>
            <dd className="text-sm font-semibold text-fg tabular">{plan.limits.students >= UNLIMITED ? "Unlimited" : `Up to ${formatNumber(plan.limits.students)}`}</dd>
          </div>
          <div>
            <dt className="text-2xs text-fg-muted">SMS / month</dt>
            <dd className="text-sm font-semibold text-fg tabular">{limitText(plan.limits.smsPerMonth)}</dd>
          </div>
          <div>
            <dt className="text-2xs text-fg-muted">Storage</dt>
            <dd className="text-sm font-semibold text-fg tabular">{plan.limits.storageGb >= UNLIMITED ? "Unlimited" : `${formatNumber(plan.limits.storageGb)} GB`}</dd>
          </div>
        </dl>
        {plan.pricing.perStudentPrice && plan.limits.students < UNLIMITED ? (
          <p className="-mt-2 text-xs text-fg-muted">Extra students {formatMoney(plan.pricing.perStudentPrice)} each per year</p>
        ) : null}

        <div>
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-fg-muted">Modules</p>
          <ul className="space-y-1.5">
            {MODULE_KEYS.filter((m) => m !== "dashboard" && m !== "users" && m !== "settings").map((m) => (
              <Row key={m} on={plan.modules.includes(m)}>
                {MODULE_LABEL[m]}
                {m === "communication" && plan.excludedFeatures.includes("communication.campaigns") && plan.modules.includes(m) ? " (basic)" : ""}
              </Row>
            ))}
          </ul>
        </div>
        <div>
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-fg-muted">Features</p>
          <ul className="space-y-1.5">
            {(Object.keys(FEATURE_WORDS) as PlanFeatureKey[]).map((f) => (
              <Row key={f} on={plan.features[f]}>
                {FEATURE_WORDS[f]}
              </Row>
            ))}
          </ul>
        </div>
      </div>
      {(subscribers !== undefined || footer) && (
        <div className="mt-5 flex items-center justify-between gap-3 border-t border-border pt-4">
          {subscribers !== undefined && <span className="text-xs text-fg-muted">{subscribers === 1 ? "1 school" : `${formatNumber(subscribers)} schools`}</span>}
          {footer}
        </div>
      )}
    </Card>
  );
}
