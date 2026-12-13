/** Small pieces the billing pages share. */
import type { ReactNode } from "react";
import { CreditCard } from "lucide-react";

import { StatusChip } from "@/components/ui/StatusChip";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { STATUS_LABEL, SUBSCRIPTION_TONE } from "@/components/platform/billing/meta";
import type { UsageItem } from "@/lib/billing/usage";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { InvoiceStatus, InvoiceType, PaymentMethod, PaymentStatus, SubscriptionStatus } from "@/types/billing";
import { MethodChip } from "@/components/ui/MethodChip";
import { INVOICE_STATUS, INVOICE_TYPE_LABEL, INVOICE_TYPE_TONE, METHOD_CHIP, PAYMENT_STATUS } from "@/components/platform/billing/ledgerMeta";

export { Money, AmountRow } from "@/components/finance/FinanceBits";

export function SubscriptionStatusChip({ status, size }: { status: SubscriptionStatus; size?: "sm" | "md" }) {
  return (
    <StatusChip tone={SUBSCRIPTION_TONE[status]} size={size} dot>
      {STATUS_LABEL[status]}
    </StatusChip>
  );
}

/** "1,245 / 1,500 students" with a bar coloured by how close it is. */
export function UsageMeter({ item, compact, className }: { item: UsageItem; compact?: boolean; className?: string }) {
  const tone = item.state === "over" ? "danger" : item.state === "near" ? "warning" : "brand";
  return (
    <div className={cn("min-w-0", className)}>
      <div className="flex items-baseline justify-between gap-2 text-xs">
        {!compact && <span className="text-fg-muted">{item.label}</span>}
        <span className={cn("tabular", item.state === "over" ? "font-medium text-danger" : item.state === "near" ? "font-medium text-warning" : "text-fg")}>
          {formatNumber(item.used)}
          <span className="text-fg-muted"> / {item.unlimited ? "Unlimited" : formatNumber(item.limit)}</span>
        </span>
      </div>
      {!item.unlimited && <ProgressBar className="mt-1.5" size="sm" value={Math.min(item.used, item.limit)} max={item.limit || 1} tone={tone} label={`${item.label}: ${item.percent}% used`} />}
    </div>
  );
}

/** Label over value, for fact grids. */
export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-fg-muted">{label}</dt>
      <dd className="mt-0.5 break-words text-sm font-medium text-fg">{children}</dd>
    </div>
  );
}

export function InvoiceStatusChip({ status }: { status: InvoiceStatus }) {
  const s = INVOICE_STATUS[status];
  return (
    <StatusChip tone={s.tone} dot>
      {s.label}
    </StatusChip>
  );
}

export function InvoiceTypeChip({ type }: { type: InvoiceType }) {
  return (
    <StatusChip tone={INVOICE_TYPE_TONE[type]}>
      {INVOICE_TYPE_LABEL[type]}
    </StatusChip>
  );
}

export function PaymentStatusChip({ status }: { status: PaymentStatus }) {
  const s = PAYMENT_STATUS[status];
  return (
    <StatusChip tone={s.tone} dot>
      {s.label}
    </StatusChip>
  );
}

/** Finance method chips (same colour dots); card has no Finance chip. */
export function BillingMethodChip({ method }: { method: PaymentMethod }) {
  const id = METHOD_CHIP[method];
  if (id) return <MethodChip method={id} />;
  return (
    <span className="inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-pill bg-surface-muted px-3 text-xs font-medium text-fg">
      <CreditCard className="h-3.5 w-3.5 text-fg-muted" aria-hidden />
      Card
    </span>
  );
}
