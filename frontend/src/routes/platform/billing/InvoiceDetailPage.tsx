/** Plans & Billing › one invoice: the A4 tax invoice, its money, and what can be done with it. */
import { useState } from "react";
import { Ban, Copy, Download, FilePlus2, HandCoins, History, ReceiptText, Send, Trash2, Wallet } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { EmptyState } from "@/components/ui/EmptyState";
import { ListItem } from "@/components/ui/ListItem";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { Timeline } from "@/components/ui/Timeline";
import { BillingPage } from "@/components/platform/billing/BillingPage";
import { AmountRow, BillingMethodChip, InvoiceStatusChip, InvoiceTypeChip, Money, PaymentStatusChip } from "@/components/platform/billing/BillingBits";
import { InvoiceDocument } from "@/components/platform/billing/InvoiceDocument";
import { InvoiceDialogs, type InvoiceAction } from "@/components/platform/billing/InvoiceDialogs";
import { billingPaths } from "@/components/platform/billing/meta";
import { ledgerPaths } from "@/components/platform/billing/ledgerMeta";
import { RecordPaymentDrawer } from "@/components/platform/billing/RecordPaymentDrawer";
import { usePlatformCan } from "@/components/platform/usePlatformCan";
import { useInvoiceDetail, useLedgerActions } from "@/hooks/useBillingLedger";
import { useInvoicePrint } from "@/hooks/useInvoicePrint";
import { formatDate, formatDateTime } from "@/lib/format";
import type { InvoiceEventType } from "@/types/billing";

const EVENT_TONE: Partial<Record<InvoiceEventType, "success" | "danger" | "warning" | "brand" | "neutral">> = {
  payment: "success",
  void: "danger",
  overdue: "warning",
  refund: "warning",
  "credit-note": "brand",
};

export function InvoiceDetailPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const query = useInvoiceDetail(id);
  const d = query.data;
  const canManage = usePlatformCan("platform.invoices.manage");
  const canPay = usePlatformCan("platform.payments.manage");
  const a = useLedgerActions();
  const [action, setAction] = useState<InvoiceAction>(null);
  const [paying, setPaying] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const { printInvoice, sheet } = useInvoicePrint();

  if (query.isPending) return <PageSkeleton />;
  if (!d) {
    return (
      <BillingPage title="Invoice" crumbs={[{ label: "Invoices", to: ledgerPaths.invoices() }, { label: "Not found" }]}>
        <Card>
          <EmptyState icon={ReceiptText} title="Invoice not found" description="It may have been a draft that was deleted." action={<Button shape="pill" onClick={() => navigate(ledgerPaths.invoices())}>All invoices</Button>} />
        </Card>
      </BillingPage>
    );
  }

  const inv = d.invoice;
  const live = inv.status !== "draft" && inv.status !== "void";
  const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : "Something went wrong.");
  const copyLink = () =>
    navigator.clipboard
      .writeText(d.payLink)
      .then(() => toast.success("Pay link copied."))
      .catch(() => toast.error("Couldn't copy. The link is on the printed invoice."));

  return (
    <BillingPage
      title={inv.number || "Draft invoice"}
      description={
        <span className="flex flex-wrap items-center gap-2">
          <Link to={d.invoice.subscriptionId ? billingPaths.subscription(d.invoice.subscriptionId) : ledgerPaths.invoices()} className="font-medium text-fg hover:underline">
            {d.schoolName}
          </Link>
          <InvoiceTypeChip type={inv.type} />
          <InvoiceStatusChip status={inv.status} />
        </span>
      }
      crumbs={[{ label: "Plans & Billing", to: billingPaths.overview() }, { label: "Invoices", to: ledgerPaths.invoices() }, { label: inv.number || "Draft" }]}
      actions={
        <>
          <Button variant="outline" shape="pill" onClick={() => printInvoice(inv.id)}>
            <Download aria-hidden />
            Download PDF
          </Button>
          {inv.status === "draft" && canManage ? (
            <Button shape="pill" loading={a.issueDraft.isPending} onClick={() => a.issueDraft.mutate(inv.id, { onSuccess: (x) => toast.success(`Invoice ${x.number} issued.`), onError: fail })}>
              Issue invoice
            </Button>
          ) : (
            live &&
            canPay &&
            inv.balance > 0 && (
              <Button shape="pill" onClick={() => setPaying(true)}>
                <HandCoins aria-hidden />
                Record Payment
              </Button>
            )
          )}
        </>
      }
    >
      <div className="grid items-start gap-grid xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Card className="overflow-hidden">
          <div className="mx-auto max-w-[52rem] p-6 sm:p-10">
            <InvoiceDocument d={d} />
          </div>
        </Card>

        <div className="space-y-grid">
          <Card title="Status" icon={Wallet}>
            <div className="space-y-2">
              <AmountRow label="Total" amount={<Money amount={inv.total} />} />
              <AmountRow label="Paid" amount={<Money amount={inv.amountPaid} />} />
              {inv.credited > 0 && <AmountRow label="Credit notes" amount={<Money amount={inv.credited} />} />}
              <AmountRow strong label="Balance" amount={<Money amount={inv.balance} />} tone={inv.balance === 0 && live ? "success" : undefined} />
            </div>
            <p className={inv.status === "overdue" ? "mt-3 text-xs font-medium text-danger" : "mt-3 text-xs text-fg-muted"}>
              {inv.status === "void" ? `Void: ${inv.voidReason ?? ""}` : inv.status === "paid" ? "Paid in full." : d.daysOverdue > 0 ? `${d.daysOverdue} days overdue (due ${formatDate(inv.dueDate)})` : `Due ${formatDate(inv.dueDate)}`}
            </p>
          </Card>

          {(canManage || canPay) && inv.status !== "void" && (
            <Card title="Actions">
              <div className="grid grid-cols-2 gap-2">
                {live && canManage && (
                  <Button variant="outline" shape="pill" size="sm" onClick={() => setAction("send")}>
                    <Send aria-hidden />
                    Send
                  </Button>
                )}
                {live && canPay && inv.balance > 0 && (
                  <Button variant="outline" shape="pill" size="sm" onClick={() => setPaying(true)}>
                    <HandCoins aria-hidden />
                    Record payment
                  </Button>
                )}
                {live && canManage && (
                  <Button variant="outline" shape="pill" size="sm" onClick={() => setAction("credit")}>
                    <FilePlus2 aria-hidden />
                    Credit note
                  </Button>
                )}
                {live && (
                  <Button variant="outline" shape="pill" size="sm" onClick={copyLink} disabled={inv.balance === 0}>
                    <Copy aria-hidden />
                    Copy pay link
                  </Button>
                )}
                {live && canManage && inv.amountPaid === 0 && (
                  <Button variant="outline" shape="pill" size="sm" className="text-danger" onClick={() => setAction("void")}>
                    <Ban aria-hidden />
                    Void
                  </Button>
                )}
                {inv.status === "draft" && canManage && (
                  <Button variant="outline" shape="pill" size="sm" className="text-danger" onClick={() => setDeleting(true)}>
                    <Trash2 aria-hidden />
                    Delete draft
                  </Button>
                )}
              </div>
              {live && inv.amountPaid > 0 && canManage && <p className="mt-3 text-xs text-fg-muted">Money was received, so it can't be voided. Use a credit note, or refund the payment.</p>}
            </Card>
          )}

          <Card title="Payments" icon={HandCoins}>
            {d.payments.length || d.creditNotes.length ? (
              <ul>
                {d.payments.map((p) => {
                  const here = p.allocations.find((x) => x.invoiceId === inv.id)?.amount;
                  return (
                    <li key={p.id}>
                      <ListItem
                        divided
                        title={<BillingMethodChip method={p.method} />}
                        subtitle={`${formatDate(p.receivedAt.slice(0, 10))}${p.reference ? ` · ${p.reference}` : ""}`}
                        trailing={
                          <span className="flex flex-col items-end gap-1">
                            <Money amount={here ?? p.amount} className="text-sm text-fg" />
                            <PaymentStatusChip status={p.status} />
                          </span>
                        }
                        onClick={() => navigate(ledgerPaths.payments(`q=${encodeURIComponent(p.reference || p.id)}`))}
                      />
                    </li>
                  );
                })}
                {d.creditNotes.map((c) => (
                  <li key={c.id}>
                    <ListItem divided title={<span className="font-mono text-sm">{c.number}</span>} subtitle={`${formatDate(c.issueDate)} · ${c.reason}`} trailing={<Money amount={c.amount} className="text-sm text-success" />} />
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState compact title="Nothing received yet" />
            )}
          </Card>

          <Card title="Timeline" icon={History}>
            <Timeline
              items={[...inv.events].reverse().map((e, i) => ({
                id: `${e.at}-${i}`,
                title: e.text,
                description: e.by,
                meta: formatDateTime(e.at),
                tone: EVENT_TONE[e.type] ?? "neutral",
              }))}
            />
          </Card>
        </div>
      </div>

      <InvoiceDialogs invoice={inv} action={action} onClose={() => setAction(null)} />
      <RecordPaymentDrawer open={paying} onOpenChange={setPaying} schoolId={inv.schoolId} invoiceId={inv.id} />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title="Delete this draft?"
        description="Drafts have no number yet, so nothing is skipped in the sequence."
        confirmLabel="Delete draft"
        variant="danger"
        onConfirm={() =>
          a.deleteDraft.mutate(inv.id, {
            onSuccess: () => {
              toast.success("Draft deleted.");
              navigate(ledgerPaths.invoices());
            },
            onError: fail,
          })
        }
      />
      {sheet}
    </BillingPage>
  );
}
