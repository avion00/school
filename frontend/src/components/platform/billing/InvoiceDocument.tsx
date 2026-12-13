/**
 * A SchoolOS tax invoice as a document: letterhead, bill-to with PAN, lines,
 * subtotal → discount → taxable → VAT 13% → total, amount in words, how to
 * pay and a "Pay online" QR. Shown on screen and printed on A4.
 */
import { QRCodeSVG } from "qrcode.react";

import { PrintSheet } from "@/components/print/PrintSheet";
import { amountInWords } from "@/lib/billing/invoicing";
import { formatDate, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { InvoiceDetail } from "@/services/platform/billingLedger";

function Row({ label, value, strong, tone }: { label: string; value: string; strong?: boolean; tone?: "success" }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4 py-0.5", strong && "border-t border-border pt-2 text-base font-semibold")}>
      <span className={strong ? "text-fg" : "text-fg-muted"}>{label}</span>
      <span className={cn("tabular", tone === "success" && "text-success")}>{value}</span>
    </div>
  );
}

export function InvoiceDocument({ d, className }: { d: InvoiceDetail; className?: string }) {
  const inv = d.invoice;
  const voided = inv.status === "void";
  const draft = inv.status === "draft";
  return (
    <article aria-label={`Invoice ${inv.number || "draft"}`} className={cn("relative space-y-5 bg-surface text-sm text-fg", className)}>
      {(voided || draft) && (
        <p aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center text-display font-bold uppercase tracking-widest text-danger/20 [transform:rotate(-18deg)]">
          {voided ? "Void" : "Draft"}
        </p>
      )}
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="min-w-0">
          <p className="text-lg font-semibold tracking-tight">{d.seller.name}</p>
          <p className="text-xs text-fg-muted">{d.seller.address}</p>
          <p className="text-xs text-fg-muted">
            PAN {d.seller.pan} · {d.seller.email}
          </p>
        </div>
        <div className="text-right">
          <p className="text-title font-semibold tracking-wide">TAX INVOICE</p>
          <p className="font-mono text-sm">{inv.number || "Not numbered yet"}</p>
        </div>
      </header>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <p className="text-2xs font-medium uppercase tracking-wide text-fg-muted">Bill to</p>
          <p className="mt-1 font-semibold">{inv.billTo.schoolName}</p>
          <p className="text-fg-muted">{inv.billTo.address}</p>
          {inv.billTo.panVat && <p className="text-fg-muted">PAN {inv.billTo.panVat}</p>}
          <p className="text-fg-muted">
            {inv.billTo.contactName} · {inv.billTo.email}
          </p>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 sm:justify-self-end">
          <dt className="text-fg-muted">Issue date</dt>
          <dd className="text-right tabular">{formatDate(inv.issueDate)}</dd>
          <dt className="text-fg-muted">Due date</dt>
          <dd className="text-right tabular">{formatDate(inv.dueDate)}</dd>
          {inv.periodStart && inv.periodEnd && (
            <>
              <dt className="text-fg-muted">Period</dt>
              <dd className="text-right tabular">
                {formatDate(inv.periodStart)} – {formatDate(inv.periodEnd)}
              </dd>
            </>
          )}
          {inv.fiscalYear && (
            <>
              <dt className="text-fg-muted">Fiscal year</dt>
              <dd className="text-right tabular">
                {inv.fiscalYear}/{String((inv.fiscalYear + 1) % 100).padStart(2, "0")}
              </dd>
            </>
          )}
        </dl>
      </div>

      <table className="w-full border-collapse">
        <caption className="sr-only">Invoice lines</caption>
        <thead>
          <tr className="bg-surface-muted text-left text-xs">
            <th scope="col" className="rounded-l-md px-2 py-1.5 font-semibold">
              Description
            </th>
            <th scope="col" className="px-2 py-1.5 text-right font-semibold">
              Qty
            </th>
            <th scope="col" className="px-2 py-1.5 text-right font-semibold">
              Rate
            </th>
            <th scope="col" className="rounded-r-md px-2 py-1.5 text-right font-semibold">
              Amount
            </th>
          </tr>
        </thead>
        <tbody>
          {inv.lines.map((l) => (
            <tr key={l.id} className="border-b border-border/60 align-top">
              <td className="px-2 py-1.5">
                {l.description}
                {!l.taxable && <span className="ml-1.5 text-2xs text-fg-muted">(no VAT)</span>}
              </td>
              <td className="px-2 py-1.5 text-right tabular">{l.qty}</td>
              <td className="whitespace-nowrap px-2 py-1.5 text-right tabular">{formatMoney(l.unitPrice)}</td>
              <td className={cn("whitespace-nowrap px-2 py-1.5 text-right tabular", l.amount < 0 && "text-success")}>{formatMoney(l.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="ml-auto w-full max-w-xs">
        <Row label="Subtotal" value={formatMoney(inv.subtotal)} />
        {inv.discount > 0 && <Row label="Discount" value={formatMoney(-inv.discount)} tone="success" />}
        <Row label="Taxable amount" value={formatMoney(inv.taxableAmount)} />
        <Row label={`VAT ${inv.vatRate}%`} value={formatMoney(inv.vatAmount)} />
        <Row strong label="Total" value={formatMoney(inv.total)} />
        {(inv.amountPaid > 0 || inv.credited > 0) && !voided && (
          <>
            {inv.amountPaid > 0 && <Row label="Paid" value={formatMoney(-inv.amountPaid)} />}
            {inv.credited > 0 && <Row label="Credit notes" value={formatMoney(-inv.credited)} />}
            <Row strong label="Balance due" value={formatMoney(inv.balance)} />
          </>
        )}
      </div>
      <p className="text-xs italic text-fg-muted">{amountInWords(inv.total)}</p>

      {inv.notes && <p className="rounded-control bg-surface-muted px-3 py-2 text-xs text-fg-muted">{inv.notes}</p>}
      {voided && inv.voidReason && <p className="text-xs font-medium text-danger">Void: {inv.voidReason}</p>}

      <footer className="flex flex-wrap items-end justify-between gap-4 border-t border-border pt-4 text-xs">
        <div className="space-y-0.5">
          <p className="font-semibold text-fg">How to pay</p>
          <p className="text-fg-muted">Online: eSewa, Khalti, Fonepay or ConnectIPS from Settings › Subscription & Billing.</p>
          <p className="text-fg-muted">
            Bank: {d.seller.bank.bank}, {d.seller.bank.name}, A/C {d.seller.bank.number} ({d.seller.bank.branch}). Use {inv.number || "the invoice number"} as the reference.
          </p>
        </div>
        {!voided && !draft && inv.balance > 0 && (
          <div className="flex flex-col items-center gap-1">
            <QRCodeSVG aria-label="Pay online" value={d.payLink} size={72} fgColor="currentColor" bgColor="transparent" level="M" />
            <span className="font-medium text-fg">Pay online</span>
          </div>
        )}
      </footer>
    </article>
  );
}

/** The invoice alone on A4 (the browser's print dialog also saves it as PDF). */
export function InvoicePrintSheet({ d }: { d: InvoiceDetail }) {
  return (
    <PrintSheet title={d.invoice.number || "Draft invoice"}>
      <InvoiceDocument d={d} />
    </PrintSheet>
  );
}
