import { CheckCircle2 } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";

import { SchoolEmblem } from "@/components/exams/SchoolEmblem";
import { PrintSheet } from "@/components/print/PrintSheet";
import { LetterheadFooter } from "@/components/reports/Letterhead";
import { useSchoolDocumentProfile } from "@/hooks/useSchoolDocumentProfile";
import { schoolCode } from "@/services/branding";
import { schoolProfileNow } from "@/services/schoolProfileService";
import type { SchoolDocumentProfile } from "@/types/reports";
import { formatDateTime } from "@/lib/finance/calendar";
import { amountInWords } from "@/lib/finance/money";
import { formatMoney } from "@/lib/format";
import { PAYMENT_METHOD } from "@/lib/finance/paymentMethods";
import { cn } from "@/lib/utils";
import type { Receipt, ReceiptStatus } from "@/types/finance";

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[7.5rem_auto_1fr] gap-1">
      <dt className="text-fg-muted">{label}</dt>
      <span aria-hidden className="text-fg-muted">
        :
      </span>
      <dd className="min-w-0 break-words font-medium text-fg">{value}</dd>
    </div>
  );
}

/**
 * A fee receipt as a document: school header, lines, total, amount in words,
 * method and reference, QR code and cashier. A voided one says so across it.
 */
export function ReceiptDocument({ receipt, status, className, profile }: { receipt: Receipt; status?: ReceiptStatus; className?: string; /** Overrides the saved school profile (settings previews). */ profile?: SchoolDocumentProfile }) {
  const saved = useSchoolDocumentProfile().data ?? schoolProfileNow();
  const school = profile ?? saved;
  const voided = status === "void";
  const method = PAYMENT_METHOD[receipt.method].label;
  return (
    <article aria-label={`Receipt ${receipt.number}`} className={cn("relative space-y-3 text-body text-fg", className)}>
      {voided && (
        <p aria-label="This receipt is void" className="pointer-events-none absolute inset-0 flex items-center justify-center text-display font-bold uppercase tracking-widest text-danger/25 [transform:rotate(-18deg)]">
          Void
        </p>
      )}
      <header className="flex items-center justify-center gap-3 border-b border-border pb-3">
        <SchoolEmblem src={school.logoUrl} className="h-10 w-10 shrink-0" />
        <div>
          <p className="text-base font-semibold">{school.name}</p>
          <p className="text-xs text-fg-muted">{school.contactLine ?? school.address}</p>
        </div>
      </header>
      <h3 className="text-center text-title font-semibold">Payment Receipt</h3>
      <dl className="space-y-0.5">
        <Fact label="Receipt No." value={receipt.number} />
        <Fact label="Date & Time" value={formatDateTime(receipt.paidAt)} />
        <Fact label="Student" value={receipt.studentName} />
        <Fact label="Class" value={receipt.classLabel} />
      </dl>
      <table className="w-full border-collapse">
        <caption className="sr-only">Fees paid</caption>
        <thead>
          <tr className="bg-surface-muted text-left">
            <th scope="col" className="rounded-l-md px-2 py-1 font-semibold">Description</th>
            <th scope="col" className="px-2 py-1 text-center font-semibold">Qty</th>
            <th scope="col" className="rounded-r-md px-2 py-1 text-right font-semibold">Amount</th>
          </tr>
        </thead>
        <tbody>
          {receipt.items.map((item, i) => (
            <tr key={i}>
              <td className="px-2 py-0.5">{item.label}</td>
              <td className="px-2 py-0.5 text-center tabular">{item.qty}</td>
              <td className="whitespace-nowrap px-2 py-0.5 text-right tabular">{formatMoney(item.amount)}</td>
            </tr>
          ))}
          {receipt.concession > 0 && (
            <tr className="border-t border-border">
              <td className="px-2 py-1" colSpan={2}>
                Concession
              </td>
              <td className="whitespace-nowrap px-2 py-1 text-right tabular text-success">{formatMoney(-receipt.concession)}</td>
            </tr>
          )}
        </tbody>
      </table>
      <div className="flex items-baseline justify-between rounded-control bg-surface-muted px-3 py-2">
        <span className="font-semibold">Total Paid</span>
        <span className={cn("text-xl font-semibold tabular", voided && "line-through")}>{formatMoney(receipt.amount)}</span>
      </div>
      <p className="text-center text-xs italic text-fg-muted">{amountInWords(receipt.amount)}</p>
      <dl className="space-y-0.5 border-t border-border pt-2">
        <Fact label="Payment Method" value={method} />
        <Fact label="Reference" value={receipt.reference ?? "—"} />
        {receipt.received !== null && receipt.change !== null && receipt.change > 0 && <Fact label="Cash / Change" value={`${formatMoney(receipt.received)} / ${formatMoney(receipt.change)}`} />}
        {receipt.remarks && <Fact label="Remarks" value={receipt.remarks} />}
      </dl>
      <footer className="flex items-center gap-4">
        <QRCodeSVG aria-hidden="true" value={`${schoolCode()}-FEE:${receipt.number}:${receipt.amount}:${receipt.paidAt}`} size={64} fgColor="currentColor" bgColor="transparent" level="M" />
        <div className="text-xs">
          {voided ? (
            <p className="font-semibold text-danger">Void — not valid</p>
          ) : (
            <p className="flex items-center gap-1 font-semibold text-success">
              Verified <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
            </p>
          )}
          <p className="text-fg-muted">{receipt.number}</p>
          <p className="text-fg-muted">Cashier: {receipt.cashierName}</p>
        </div>
      </footer>
      <LetterheadFooter profile={school} />
    </article>
  );
}

/** The receipt alone on an A5 page (browser print dialog also saves it as PDF). */
export function ReceiptPrintSheet({ receipt, status }: { receipt: Receipt; status?: ReceiptStatus }) {
  return (
    <PrintSheet title={receipt.number}>
      <div className="print-a5">
        <ReceiptDocument receipt={receipt} status={status} />
      </div>
    </PrintSheet>
  );
}
