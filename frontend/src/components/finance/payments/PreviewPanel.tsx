import { useState } from "react";
import { Ban, Download, HandCoins, Printer, ReceiptText, Send, Undo2, X } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import { ApprovalButtons } from "@/components/finance/ApprovalList";
import { AmountRow, ReasonDialog } from "@/components/finance/FinanceBits";
import { financePaths, INVOICE_STATUS, RECEIPT_STATUS, requestedBy } from "@/components/finance/meta";
import { ReceiptDocument, ReceiptPrintSheet } from "@/components/finance/ReceiptSheet";
import { PrintSheet } from "@/components/print/PrintSheet";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { Card } from "@/components/ui/card";
import { IconButton } from "@/components/ui/icon-button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { SchoolEmblem } from "@/components/exams/SchoolEmblem";
import { useSchoolDocumentProfile } from "@/hooks/useSchoolDocumentProfile";
import { schoolProfileNow } from "@/services/schoolProfileService";
import { useApprovals, useInvoice, useReceipt, useRefundable, useRequestRefund, useRequestVoid, useSendReceipt } from "@/hooks/finance/useFinance";
import { usePrintDocument } from "@/hooks/finance/usePrintDocument";
import { formatDate, monthLabel } from "@/lib/finance/calendar";
import { formatMoney, currencySymbol } from "@/lib/format";
import type { InvoiceRow, ReceiptDetail } from "@/types/finance";
import { RecordHistory } from "@/components/audit/RecordHistory";
import { useMayReadHistory } from "@/hooks/audit/useAudit";

export type ReceiptAction = "void" | "refund";

/** Void and refund dialogs for one receipt; both need a reason and usually a second person. */
export function ReceiptActionDialogs({ receiptId, number, action, onClose }: { receiptId: string; number: string; action: ReceiptAction | null; onClose: () => void }) {
  const voidIt = useRequestVoid();
  const refund = useRequestRefund();
  const refundable = useRefundable(action === "refund" ? receiptId : "");
  return (
    <>
      <ReasonDialog
        open={action === "void"}
        onOpenChange={(o) => !o && onClose()}
        title={`Void ${number}?`}
        description="The receipt stays on record, struck through. Its dues become payable again once the void is approved."
        confirmLabel="Request void"
        danger
        loading={voidIt.isPending}
        suggestions={["Duplicate entry", "Wrong student selected", "Wrong amount"]}
        onConfirm={(reason) =>
          voidIt.mutate(
            { receiptId, reason },
            {
              onSuccess: (r) => {
                toast.success(r.status === "pending" ? `Void of ${number} sent for approval.` : `${number} voided.`);
                onClose();
              },
            },
          )
        }
      />
      <ReasonDialog
        open={action === "refund" && refundable.data !== undefined}
        onOpenChange={(o) => !o && onClose()}
        title={`Refund on ${number}`}
        description="A refund is a new entry; the receipt itself does not change."
        confirmLabel="Request refund"
        amount={{ label: `Amount to return (${currencySymbol()})`, initial: refundable.data ?? 0, max: refundable.data ?? 0 }}
        loading={refund.isPending}
        suggestions={["Paid twice by mistake", "Service stopped mid-month"]}
        onConfirm={(reason, amount) =>
          refund.mutate(
            { receiptId, amount, reason },
            {
              onSuccess: (r) => {
                toast.success(r.status === "pending" ? "Refund sent for approval." : "Refund recorded.");
                onClose();
              },
            },
          )
        }
      />
    </>
  );
}

function ReceiptBody({ detail }: { detail: ReceiptDetail }) {
  const { receipt, status, approval, voidRecord, refunds } = detail;
  const approvals = useApprovals(["void", "refund"]);
  const send = useSendReceipt();
  const printDocument = usePrintDocument();
  const print = () => printDocument(<ReceiptPrintSheet receipt={receipt} status={status} />);
  const [action, setAction] = useState<ReceiptAction | null>(null);
  const view = approvals.data?.find((a) => a.request.id === approval?.id);
  const voided = status === "void";
  const locked = voided || Boolean(approval);
  return (
    <div className="space-y-3">
      <StatusChip tone={RECEIPT_STATUS[status].tone} size="md">
        {RECEIPT_STATUS[status].label}
      </StatusChip>
      {approval && (
        <Callout tone="warning" title={`${approval.kind === "void" ? "Void" : "Refund"} waiting for approval`} actions={view && <ApprovalButtons view={view} />}>
          {approval.reason} · {requestedBy(approval)}
        </Callout>
      )}
      {voidRecord && (
        <Callout tone="danger" title="Voided">
          {voidRecord.reason} · approved by {voidRecord.approvedBy}
        </Callout>
      )}
      <ReceiptDocument receipt={receipt} status={status} className="rounded-tile border border-border p-4" />
      {refunds.length > 0 && (
        <ul className="space-y-1 text-xs text-fg-muted">
          {refunds.map((r) => (
            <li key={r.id}>
              Refund {formatMoney(r.amount)} · {r.reason} · asked by {r.requestedBy}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" shape="pill" onClick={print}>
          <Printer aria-hidden />
          Print
        </Button>
        <Button variant="soft" size="sm" shape="pill" onClick={print} title="Choose “Save as PDF” in the print dialog">
          <Download aria-hidden />
          Download PDF
        </Button>
        <Button size="sm" shape="pill" className="flex-1" disabled={voided} loading={send.isPending} onClick={() => send.mutate(receipt.id, { onSuccess: (r) => toast.success(`${receipt.number} sent to ${r.to}.`) })}>
          <Send aria-hidden />
          Send to Parent
        </Button>
      </div>
      {!voided && (
        <div className="grid grid-cols-2 gap-2">
          <Button permission="fees.edit" variant="outline" size="sm" shape="pill" disabled={locked} onClick={() => setAction("refund")}>
            <Undo2 aria-hidden />
            Refund
          </Button>
          <Button permission="fees.edit" variant="outline" size="sm" shape="pill" className="text-danger" disabled={locked} onClick={() => setAction("void")}>
            <Ban aria-hidden />
            Void receipt
          </Button>
          <p className="col-span-2 text-center text-xs text-fg-muted">Both need a reason and approval.</p>
        </div>
      )}
      <ReceiptActionDialogs receiptId={receipt.id} number={receipt.number} action={action} onClose={() => setAction(null)} />
    </div>
  );
}

function InvoiceDocument({ row }: { row: InvoiceRow }) {
  const { invoice } = row;
  const school = useSchoolDocumentProfile().data ?? schoolProfileNow();
  return (
    <article aria-label={`Invoice ${invoice.number}`} className="space-y-3 text-body text-fg">
      <header className="border-b border-border pb-3 text-center">
        {school.logoUrl && <SchoolEmblem src={school.logoUrl} className="mx-auto mb-1 h-10 w-10" />}
        <p className="text-base font-semibold">{school.name}</p>
        <p className="text-xs text-fg-muted">{school.contactLine ?? school.address}</p>
        <h3 className="mt-2 text-title font-semibold">Fee Invoice</h3>
      </header>
      <div className="flex flex-wrap justify-between gap-2">
        <div>
          <p className="font-medium">{row.studentName}</p>
          <p className="text-xs text-fg-muted">Class {row.classLabel}</p>
        </div>
        <div className="text-right text-xs text-fg-muted">
          <p className="font-medium text-fg">{invoice.number}</p>
          <p>{monthLabel(invoice.month, "bs")}</p>
          <p>
            Issued {formatDate(invoice.issueDate)} · Due {formatDate(invoice.dueDate)}
          </p>
        </div>
      </div>
      <table className="w-full">
        <caption className="sr-only">Invoice lines</caption>
        <thead>
          <tr className="bg-surface-muted text-left">
            <th scope="col" className="px-2 py-1 font-semibold">Description</th>
            <th scope="col" className="px-2 py-1 text-right font-semibold">Amount</th>
            <th scope="col" className="px-2 py-1 text-right font-semibold">Concession</th>
          </tr>
        </thead>
        <tbody>
          {invoice.lines.map((l) => (
            <tr key={l.id} className="border-b border-border">
              <td className="px-2 py-1">{l.label}</td>
              <td className="px-2 py-1 text-right tabular">{formatMoney(l.amount)}</td>
              <td className="px-2 py-1 text-right tabular text-success">{l.concession ? `${formatMoney(-l.concession)} (${l.concessionLabel})` : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="space-y-1">
        <AmountRow label="Total" amount={formatMoney(row.total)} strong />
        <AmountRow label="Paid" amount={formatMoney(row.total - row.open)} />
        <AmountRow label="Balance" amount={formatMoney(row.open)} strong tone={row.open ? "danger" : "success"} />
      </div>
      <p className="text-center text-xs text-fg-muted">Invoices are never edited. Corrections appear as adjustments.</p>
    </article>
  );
}

function InvoiceBody({ row }: { row: InvoiceRow }) {
  const printDocument = usePrintDocument();
  const print = () =>
    printDocument(
      <PrintSheet title={row.invoice.number}>
        <InvoiceDocument row={row} />
      </PrintSheet>,
    );
  return (
    <div className="space-y-3">
      <StatusChip tone={INVOICE_STATUS[row.status].tone} size="md">
        {INVOICE_STATUS[row.status].label}
      </StatusChip>
      <div className="rounded-tile border border-border p-4">
        <InvoiceDocument row={row} />
      </div>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" shape="pill" onClick={print}>
          <Printer aria-hidden />
          Print / Save PDF
        </Button>
        {row.open > 0 && (
          <Button asChild size="sm" shape="pill" className="flex-1">
            <Link to={financePaths.collect(row.invoice.studentId)}>
              <HandCoins aria-hidden />
              Collect {formatMoney(row.open)}
            </Link>
          </Button>
        )}
      </div>
    </div>
  );
}

function ReceiptPreview({ id }: { id: string }) {
  const query = useReceipt(id);
  return (
    <AsyncContent query={query} skeleton={<Skeleton className="h-[32rem] w-full rounded-tile" />} empty={{ title: "Receipt not found", icon: ReceiptText }}>
      {(detail) => <ReceiptBody key={detail.receipt.id} detail={detail} />}
    </AsyncContent>
  );
}

function InvoicePreview({ id }: { id: string }) {
  const query = useInvoice(id);
  return (
    <AsyncContent query={query} skeleton={<Skeleton className="h-[28rem] w-full rounded-tile" />} empty={{ title: "Invoice not found", icon: ReceiptText }}>
      {(row) => <InvoiceBody key={row.invoice.id} row={row} />}
    </AsyncContent>
  );
}

/** Who touched this receipt or invoice (only for people who may read the finance log). */
function PreviewHistory({ id }: { id: string }) {
  const allowed = useMayReadHistory("fees");
  if (!allowed) return null;
  return (
    <section aria-label="History" className="border-t border-border pt-3 print:hidden">
      <h3 className="mb-2 text-sm font-semibold text-fg">History</h3>
      <RecordHistory module="fees" ids={[id]} bare />
    </section>
  );
}

export function PreviewContent({ kind, id }: { kind: "receipt" | "invoice"; id: string }) {
  return (
    <div className="space-y-4">
      {kind === "receipt" ? <ReceiptPreview id={id} /> : <InvoicePreview id={id} />}
      <PreviewHistory id={id} />
    </div>
  );
}

export function PreviewPanel({ kind, id, onClose }: { kind: "receipt" | "invoice"; id: string; onClose: () => void }) {
  return (
    <Card title={kind === "receipt" ? "Receipt Preview" : "Invoice Preview"} icon={Printer} actions={<IconButton icon={X} label="Close preview" size="sm" onClick={onClose} />}>
      <PreviewContent kind={kind} id={id} />
    </Card>
  );
}
