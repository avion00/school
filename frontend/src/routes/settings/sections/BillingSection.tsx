/** Settings › Subscription & Billing (School Admin): plan, usage, invoices and paying SchoolOS. */
import { useEffect, useState } from "react";
import { ArrowUpRight, CalendarClock, Check, Download, Gauge, MessageSquarePlus, ReceiptText, Rocket, Sparkles, UserPlus, Wallet } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";

import { RingChart } from "@/components/charts/RingChart";
import { SectionHeading } from "@/components/settings/module/SectionHeading";
import { PayDrawer } from "@/components/settings/billing/PayDrawer";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Callout } from "@/components/ui/Callout";
import { Card } from "@/components/ui/card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { FormField } from "@/components/ui/form-field";
import { NumberStepper } from "@/components/ui/NumberStepper";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { Textarea } from "@/components/ui/textarea";
import { AmountRow, InvoiceStatusChip, InvoiceTypeChip, Money, SubscriptionStatusChip } from "@/components/platform/billing/BillingBits";
import { cycleWord } from "@/components/platform/billing/meta";
import { useInvoicePrint } from "@/hooks/useInvoicePrint";
import { useSchoolBilling, useSchoolBillingActions, useSchoolUpgradePreview } from "@/hooks/useBillingLedger";
import { vatOn } from "@/lib/billing/pricing";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { MODULE_LABEL } from "@/lib/tenancy/modules";
import type { SchoolBilling } from "@/services/platform/billingLedger";
import type { Invoice, Plan } from "@/types/billing";

const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : "Something went wrong.");

export function BillingSection() {
  const query = useSchoolBilling();
  const b = query.data;
  const [params, setParams] = useSearchParams();
  const [paying, setPaying] = useState<string[] | null>(null);
  const [comparing, setComparing] = useState(false);
  const [buying, setBuying] = useState<"sms" | "students" | null>(null);
  const { printInvoice, sheet } = useInvoicePrint();

  // "Pay now" links (banner, emails, the QR on an invoice) open the pay flow.
  const payParam = params.get("pay");
  useEffect(() => {
    if (!payParam || !b) return;
    setPaying(payParam === "all" ? [] : [payParam]);
    setParams((p) => (p.delete("pay"), p), { replace: true });
  }, [payParam, b, setParams]);

  if (query.isPending) return <PageSkeleton />;
  if (query.isError || !b) {
    return (
      <div className="space-y-grid">
        <SectionHeading section="billing" />
        <Card>
          <EmptyState icon={ReceiptText} title={query.isError ? "Couldn't load billing" : "No subscription found"} description={query.error?.message ?? "Contact SchoolOS support."} />
        </Card>
      </div>
    );
  }

  const columns: DataTableColumn<Invoice>[] = [
    { key: "number", header: "Invoice", card: "title", sortValue: (i) => i.number, render: (i) => <span className="font-mono text-sm text-fg">{i.number}</span> },
    { key: "type", header: "For", render: (i) => <InvoiceTypeChip type={i.type} />, hideOnMobile: true },
    { key: "date", header: "Date", sortValue: (i) => i.issueDate, render: (i) => formatDate(i.issueDate), hideOnMobile: true },
    { key: "due", header: "Due", sortValue: (i) => i.dueDate, render: (i) => <span className={i.status === "overdue" ? "font-medium text-danger" : undefined}>{formatDate(i.dueDate)}</span> },
    { key: "total", header: "Total", align: "right", sortValue: (i) => i.total, render: (i) => <Money amount={i.total} className="text-fg" /> },
    { key: "balance", header: "To pay", align: "right", sortValue: (i) => i.balance, render: (i) => (i.balance ? <Money amount={i.balance} className="font-medium text-fg" /> : <span className="text-fg-muted">—</span>) },
    { key: "status", header: "Status", render: (i) => <InvoiceStatusChip status={i.status} /> },
  ];

  return (
    <div className="space-y-grid">
      <SectionHeading
        section="billing"
        actions={
          b.balance > 0 && (
            <Button shape="pill" onClick={() => setPaying([])}>
              <Wallet aria-hidden />
              Pay {formatMoney(b.balance)}
            </Button>
          )
        }
      />
      {b.banner && <Banner b={b} onPay={() => setPaying(b.banner?.invoiceId ? [b.banner.invoiceId] : [])} />}

      <div className="grid gap-grid xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <PlanCard b={b} onCompare={() => setComparing(true)} />
        <UsageCard b={b} onBuy={setBuying} />
      </div>

      <Card title="Invoices" icon={ReceiptText} subtitle={b.credit > 0 ? `You have ${formatMoney(b.credit)} credit; it pays your next invoice.` : undefined}>
        <DataTable
          caption="Invoices from SchoolOS"
          columns={columns}
          rows={b.invoices}
          rowKey={(i) => i.id}
          cardsOnPhone
          pageSize={10}
          empty={{ title: "No invoices yet", description: "Your first invoice comes before your trial ends." }}
          rowActions={(i) => (
            <span className="flex items-center gap-1">
              <IconButton icon={Download} label={`Download ${i.number} as PDF`} size="sm" onClick={() => printInvoice(i.id)} />
              {i.balance > 0 && i.status !== "void" && (
                <Button size="xs" shape="pill" onClick={() => setPaying([i.id])}>
                  Pay
                </Button>
              )}
            </span>
          )}
        />
      </Card>

      <PayDrawer open={paying !== null} onOpenChange={(o) => !o && setPaying(null)} billing={b} preselect={paying ?? undefined} />
      <ComparePlans b={b} open={comparing} onOpenChange={setComparing} onPay={(id) => setPaying([id])} />
      <BuyDialog b={b} kind={buying} onClose={() => setBuying(null)} onPay={(id) => setPaying([id])} />
      {sheet}
    </div>
  );
}

function Banner({ b, onPay }: { b: SchoolBilling; onPay: () => void }) {
  const x = b.banner!;
  const text =
    x.kind === "trial-ending"
      ? `Your free trial ends ${x.days <= 0 ? "today" : `in ${x.days} ${x.days === 1 ? "day" : "days"}`}. Pay the first invoice to keep everything running.`
      : x.kind === "overdue"
        ? `An invoice is ${x.days} ${x.days === 1 ? "day" : "days"} overdue. ${formatMoney(x.amount)} to pay.`
        : `Your payment is late (${x.days} days). Pay ${formatMoney(x.amount)} to avoid suspension.`;
  return (
    <Callout tone={x.kind === "trial-ending" ? "info" : "warning"} actions={<Button size="sm" shape="pill" onClick={onPay}>Pay now</Button>}>
      {text}
    </Callout>
  );
}

function PlanCard({ b, onCompare }: { b: SchoolBilling; onCompare: () => void }) {
  const sub = b.subscription;
  const total = b.plan ? Math.max(1, sub.cycle === "yearly" ? 365 : 30) : 1;
  const left = b.daysLeft ?? 0;
  return (
    <Card title="Your plan" icon={Rocket}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="flex items-center gap-2 text-2xl font-semibold text-fg">
            {b.plan?.name ?? "Custom"}
            <SubscriptionStatusChip status={sub.status} />
          </p>
          <p className="mt-1 text-sm text-fg-muted">
            {cycleWord(sub.cycle)} · <Money amount={b.amount} className="text-fg" /> per {sub.cycle === "yearly" ? "year" : "month"} + VAT
          </p>
        </div>
        {b.renewal && sub.status !== "cancelled" && (
          <div className="flex items-center gap-3">
            <RingChart value={Math.min(100, Math.max(0, (left / total) * 100))} label="Time left in this period" className="h-12 w-12" tone={left <= 7 ? "warning" : "brand"} />
            <div>
              <p className="text-sm font-medium text-fg tabular">{left} days left</p>
              <p className="text-xs text-fg-muted">
                {sub.status === "trial" ? "Trial ends" : "Renews"} {formatDate(b.renewal)}
              </p>
            </div>
          </div>
        )}
      </div>
      {b.plan && (
        <div className="mt-5">
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-fg-muted">Included</p>
          <div className="flex flex-wrap gap-1.5">
            {b.plan.modules.map((m) => (
              <StatusChip key={m} tone="neutral">
                {MODULE_LABEL[m]}
              </StatusChip>
            ))}
          </div>
        </div>
      )}
      {b.openRequest && (
        <p className="mt-4 flex items-center gap-2 text-sm text-fg-muted">
          <CalendarClock className="h-4 w-4" aria-hidden />
          You asked for {b.plans.find((p) => p.id === b.openRequest!.planId)?.name} on {formatDate(b.openRequest.at.slice(0, 10))}. The SchoolOS team will be in touch.
        </p>
      )}
      <div className="mt-5 flex flex-wrap gap-2">
        <Button variant="outline" shape="pill" onClick={onCompare}>
          Compare plans
        </Button>
        <Button shape="pill" onClick={onCompare}>
          <ArrowUpRight aria-hidden />
          {b.canUpgrade ? "Upgrade" : "Request upgrade"}
        </Button>
      </div>
    </Card>
  );
}

function UsageCard({ b, onBuy }: { b: SchoolBilling; onBuy: (kind: "sms" | "students") => void }) {
  const near = b.usage.filter((u) => u.state !== "ok");
  return (
    <Card title="Usage" icon={Gauge}>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 xl:grid-cols-2 2xl:grid-cols-4">
        {b.usage.map((u) => (
          <div key={u.key} className="flex flex-col items-center gap-2 text-center">
            <RingChart showValue size="md" value={u.unlimited ? 0 : Math.min(100, u.percent)} format={() => (u.unlimited ? "∞" : `${u.percent}%`)} label={`${u.label}: ${u.unlimited ? "unlimited" : `${u.percent}% used`}`} tone={u.state === "over" ? "danger" : u.state === "near" ? "warning" : "brand"} />
            <div>
              <p className="text-sm font-medium text-fg">{u.label}</p>
              <p className="text-xs text-fg-muted tabular">
                {formatNumber(u.used)} / {u.unlimited ? "Unlimited" : formatNumber(u.limit)}
              </p>
            </div>
          </div>
        ))}
      </div>
      {near.length > 0 && <p className="mt-4 text-sm text-warning">{near.map((u) => u.label).join(" and ")} {near.length === 1 ? "is" : "are"} close to the limit.</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        {b.smsPack && (
          <Button variant="outline" shape="pill" size="sm" onClick={() => onBuy("sms")}>
            <MessageSquarePlus aria-hidden />
            Buy SMS pack
          </Button>
        )}
        {b.extraStudents && (
          <Button variant="outline" shape="pill" size="sm" onClick={() => onBuy("students")}>
            <UserPlus aria-hidden />
            Add students
          </Button>
        )}
      </div>
    </Card>
  );
}

function ComparePlans({ b, open, onOpenChange, onPay }: { b: SchoolBilling; open: boolean; onOpenChange: (o: boolean) => void; onPay: (invoiceId: string) => void }) {
  const a = useSchoolBillingActions();
  const current = b.plan;
  const [picked, setPicked] = useState<Plan | null>(null);
  const [note, setNote] = useState("");
  const bigger = (p: Plan) => !!current && p.sortOrder > current.sortOrder;
  const preview = useSchoolUpgradePreview(open && picked && b.canUpgrade && bigger(picked) ? picked.id : null);
  useEffect(() => {
    if (open) {
      setPicked(null);
      setNote("");
    }
  }, [open]);
  const p = preview.data?.proration;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Plans</DialogTitle>
          <DialogDescription>{b.canUpgrade ? "Upgrade now and pay only the difference for the rest of this period." : "Ask the SchoolOS team to move you to another plan."}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {b.plans.map((plan) => {
            const on = picked?.id === plan.id;
            const mine = plan.id === current?.id;
            return (
              <button
                key={plan.id}
                type="button"
                disabled={mine}
                onClick={() => setPicked(plan)}
                aria-pressed={on}
                className={cn("flex flex-col gap-2 rounded-tile border p-4 text-left transition-colors duration-fast", on ? "border-primary bg-primary-soft/50" : "border-border hover:bg-surface-muted", mine && "cursor-default bg-surface-muted")}
              >
                <span className="flex items-center justify-between gap-2 text-sm font-semibold text-fg">
                  {plan.name}
                  {mine ? <StatusChip tone="neutral">Current</StatusChip> : on && <Check className="h-4 w-4 text-primary" aria-hidden />}
                </span>
                <span className="text-lg font-semibold tabular text-fg">{plan.pricing.yearlyPrice === null ? "Custom" : `${formatMoney(plan.pricing.yearlyPrice, { compact: true })}/yr`}</span>
                <span className="text-xs text-fg-muted">{plan.tagline}</span>
                <span className="text-xs text-fg-muted">
                  {plan.modules.length} modules · {plan.limits.students >= 1e6 ? "Unlimited" : formatNumber(plan.limits.students)} students
                </span>
              </button>
            );
          })}
        </div>

        {picked && b.canUpgrade && bigger(picked) && (
          <div className="space-y-2 rounded-tile bg-surface-muted p-4">
            <p className="flex items-center gap-2 text-sm font-medium text-fg">
              <Sparkles className="h-4 w-4 text-primary" aria-hidden />
              Upgrade to {picked.name} today
            </p>
            {preview.isError ? (
              <p className="text-sm text-danger">{preview.error.message}</p>
            ) : p ? (
              <>
                {p.lines.map((l) => (
                  <AmountRow key={l.label} label={l.label} amount={<Money amount={l.kind === "credit" ? -l.amount : l.amount} />} tone={l.kind === "credit" ? "success" : undefined} />
                ))}
                <AmountRow strong label={p.net >= 0 ? "To pay now (+ VAT)" : "Credit to your next invoice"} amount={<Money amount={Math.abs(p.net)} />} />
              </>
            ) : (
              <p className="text-sm text-fg-muted">Working out the difference…</p>
            )}
          </div>
        )}
        {picked && (!b.canUpgrade || !bigger(picked)) && (
          <FormField label="Anything we should know?" hint="Optional.">
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </FormField>
        )}

        <DialogFooter>
          <Button variant="outline" shape="pill" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          {picked && b.canUpgrade && bigger(picked) ? (
            <Button
              shape="pill"
              disabled={!p}
              loading={a.upgrade.isPending}
              onClick={() =>
                a.upgrade.mutate(picked.id, {
                  onSuccess: (inv) => {
                    toast.success(`You're on ${picked.name} now.`);
                    onOpenChange(false);
                    if (inv && inv.balance > 0) onPay(inv.id);
                  },
                  onError: fail,
                })
              }
            >
              Upgrade now
            </Button>
          ) : (
            <Button
              shape="pill"
              disabled={!picked}
              loading={a.requestUpgrade.isPending}
              onClick={() =>
                picked &&
                a.requestUpgrade.mutate(
                  { planId: picked.id, note },
                  {
                    onSuccess: () => {
                      toast.success("Request sent. The SchoolOS team will contact you.");
                      onOpenChange(false);
                    },
                    onError: fail,
                  },
                )
              }
            >
              Request {picked?.name ?? "change"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function BuyDialog({ b, kind, onClose, onPay }: { b: SchoolBilling; kind: "sms" | "students" | null; onClose: () => void; onPay: (invoiceId: string) => void }) {
  const a = useSchoolBillingActions();
  const [qty, setQty] = useState(1);
  useEffect(() => setQty(kind === "students" ? 50 : 1), [kind]);
  const item = kind === "sms" ? b.smsPack : kind === "students" ? b.extraStudents : null;
  if (!kind || !item) return null;
  const price = item.price * qty;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{kind === "sms" ? "Buy SMS pack" : "Add students"}</DialogTitle>
          <DialogDescription>{kind === "sms" ? `${b.smsPack?.name}. Credits are added once the invoice is paid.` : "Raise your student limit for the rest of this period."}</DialogDescription>
        </DialogHeader>
        <FormField label={kind === "sms" ? "Packs" : "Extra students"}>
          <NumberStepper label={kind === "sms" ? "Packs" : "Extra students"} value={qty} onChange={setQty} min={1} max={kind === "sms" ? 20 : 2000} step={kind === "sms" ? 1 : 10} />
        </FormField>
        <div className="space-y-1.5 rounded-tile bg-surface-muted p-3">
          <AmountRow label={`${formatMoney(item.price)} × ${qty}`} amount={<Money amount={price} />} />
          <AmountRow label="VAT 13%" amount={<Money amount={vatOn(price)} />} />
        </div>
        <DialogFooter>
          <Button variant="outline" shape="pill" onClick={onClose}>
            Cancel
          </Button>
          <Button
            shape="pill"
            loading={a.buyAddOn.isPending}
            onClick={() =>
              a.buyAddOn.mutate(
                { addOnId: item.id, qty },
                {
                  onSuccess: (inv) => {
                    toast.success(`Invoice ${inv.number} created.`);
                    onClose();
                    onPay(inv.id);
                  },
                  onError: fail,
                },
              )
            }
          >
            Create invoice and pay
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
