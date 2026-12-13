/** Subscription detail › Invoices & Payments: the school's invoices, payments, statement and balance. */
import { useState } from "react";
import { HandCoins, Plus, ReceiptText } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/EmptyState";
import { ListItem } from "@/components/ui/ListItem";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { BillingMethodChip, InvoiceStatusChip, Money, PaymentStatusChip } from "@/components/platform/billing/BillingBits";
import { ledgerPaths } from "@/components/platform/billing/ledgerMeta";
import { NewInvoiceDrawer } from "@/components/platform/billing/NewInvoiceDrawer";
import { RecordPaymentDrawer } from "@/components/platform/billing/RecordPaymentDrawer";
import { usePlatformCan } from "@/components/platform/usePlatformCan";
import { useStatement } from "@/hooks/useBillingLedger";
import { formatDate, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Invoice, Payment } from "@/types/billing";

type View = "invoices" | "payments" | "statement";

export function SubscriptionLedgerCard({ schoolId, invoices, payments, credit }: { schoolId: string; invoices: Invoice[]; payments: Payment[]; credit: number }) {
  const navigate = useNavigate();
  const canInvoice = usePlatformCan("platform.invoices.manage");
  const canPay = usePlatformCan("platform.payments.manage");
  const [view, setView] = useState<View>("invoices");
  const [creating, setCreating] = useState(false);
  const [recording, setRecording] = useState(false);
  const statement = useStatement(view === "statement" ? schoolId : null);
  const balance = invoices.reduce((n, i) => n + i.balance, 0);
  const list = [...invoices].filter((i) => i.status !== "draft" || canInvoice).reverse();

  return (
    <Card
      title="Invoices & Payments"
      icon={ReceiptText}
      subtitle={balance ? `${formatMoney(balance)} to pay${credit ? ` · ${formatMoney(credit)} credit` : ""}` : credit ? `${formatMoney(credit)} credit` : "Nothing owed"}
      actions={
        <span className="flex gap-1.5">
          {canPay && balance > 0 && (
            <Button size="sm" variant="outline" shape="pill" onClick={() => setRecording(true)}>
              <HandCoins aria-hidden />
              Record payment
            </Button>
          )}
          {canInvoice && (
            <Button size="sm" shape="pill" onClick={() => setCreating(true)}>
              <Plus aria-hidden />
              New invoice
            </Button>
          )}
        </span>
      }
    >
      <SegmentedControl
        ariaLabel="Show"
        size="sm"
        value={view}
        onChange={(v) => setView(v as View)}
        options={[
          { value: "invoices", label: "Invoices", count: list.length },
          { value: "payments", label: "Payments", count: payments.length },
          { value: "statement", label: "Statement" },
        ]}
      />
      <div className="mt-3">
        {view === "invoices" &&
          (list.length ? (
            <ul>
              {list.map((inv) => (
                <li key={inv.id}>
                  <ListItem
                    divided
                    onClick={() => navigate(ledgerPaths.invoice(inv.id))}
                    title={<span className="font-mono text-sm">{inv.number || "Draft"}</span>}
                    subtitle={`Issued ${formatDate(inv.issueDate)} · due ${formatDate(inv.dueDate)}`}
                    trailing={
                      <span className="flex items-center gap-3">
                        <span className="text-right">
                          <Money amount={inv.total} className="text-fg" />
                          {inv.balance > 0 && inv.balance !== inv.total && <span className="block text-xs text-fg-muted">{formatMoney(inv.balance)} left</span>}
                        </span>
                        <InvoiceStatusChip status={inv.status} />
                      </span>
                    }
                  />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState compact title="No invoices yet" />
          ))}
        {view === "payments" &&
          (payments.length ? (
            <ul>
              {payments.map((p) => (
                <li key={p.id}>
                  <ListItem
                    divided
                    onClick={() => navigate(ledgerPaths.payments(`q=${encodeURIComponent(p.reference || p.id)}`))}
                    title={<BillingMethodChip method={p.method} />}
                    subtitle={`${formatDate(p.receivedAt.slice(0, 10))}${p.reference ? ` · ${p.reference}` : ""}`}
                    trailing={
                      <span className="flex items-center gap-3">
                        <Money amount={p.amount} className="text-fg" />
                        <PaymentStatusChip status={p.status} />
                      </span>
                    }
                  />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState compact title="No payments yet" />
          ))}
        {view === "statement" && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Statement of account</caption>
              <thead>
                <tr className="text-left text-xs text-fg-muted">
                  <th scope="col" className="py-1.5 font-medium">Date</th>
                  <th scope="col" className="py-1.5 font-medium">Item</th>
                  <th scope="col" className="py-1.5 text-right font-medium">Charged</th>
                  <th scope="col" className="py-1.5 text-right font-medium">Paid</th>
                  <th scope="col" className="py-1.5 text-right font-medium">Balance</th>
                </tr>
              </thead>
              <tbody>
                {(statement.data ?? []).map((l, i) => (
                  <tr key={i} className="border-t border-border/60">
                    <td className="whitespace-nowrap py-1.5 tabular text-fg-muted">{formatDate(l.date)}</td>
                    <td className="py-1.5 text-fg">{l.text}</td>
                    <td className="py-1.5 text-right tabular">{l.debit ? formatMoney(l.debit) : ""}</td>
                    <td className="py-1.5 text-right tabular text-success">{l.credit ? formatMoney(l.credit) : ""}</td>
                    <td className={cn("py-1.5 text-right font-medium tabular", l.balance > 0 ? "text-fg" : "text-fg-muted")}>{formatMoney(l.balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {statement.data && !statement.data.length && <EmptyState compact title="Nothing yet" />}
          </div>
        )}
      </div>
      <NewInvoiceDrawer open={creating} onOpenChange={setCreating} schoolId={schoolId} />
      <RecordPaymentDrawer open={recording} onOpenChange={setRecording} schoolId={schoolId} />
    </Card>
  );
}
