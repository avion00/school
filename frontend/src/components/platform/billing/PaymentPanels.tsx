/** Payments: the bank-slip check (split view), refund and reallocate dialogs. */
import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, CheckCircle2, Landmark, Sparkles, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { ReasonDialog } from "@/components/finance/FinanceBits";
import { Fact, Money } from "@/components/platform/billing/BillingBits";
import { METHOD_LABEL } from "@/components/platform/billing/ledgerMeta";
import { useCodeGate } from "@/components/platform/useCodeGate";
import { useLedgerActions } from "@/hooks/useBillingLedger";
import { oldestFirst } from "@/lib/billing/allocation";
import { DURATION, EASE_OUT } from "@/lib/motion";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ledgerService, type PaymentRow } from "@/services/platform/billingLedger";
import type { Payment } from "@/types/billing";

const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : "Something went wrong.");

/** A deposit slip drawn from what the school typed (the mock keeps only the file name). */
function SlipPreview({ p }: { p: Payment }) {
  return (
    <figure className="rounded-tile border border-dashed border-border bg-surface-muted p-4">
      <div className="rounded-control bg-surface p-4 shadow-sm">
        <div className="flex items-center justify-between border-b border-border pb-2">
          <span className="flex items-center gap-2 text-sm font-semibold text-fg">
            <Landmark className="h-4 w-4 text-fg-muted" aria-hidden />
            {p.slip?.bank ?? "Bank"}
          </span>
          <span className="text-2xs uppercase tracking-wide text-fg-muted">Deposit slip</span>
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
          <Fact label="Date">{p.slip?.date ? formatDate(p.slip.date) : "—"}</Fact>
          <Fact label="Reference">{p.slip?.reference ?? p.reference}</Fact>
          <Fact label="Amount">
            <Money amount={p.amount} />
          </Fact>
          <Fact label="Account">SchoolOS Pvt. Ltd.</Fact>
        </dl>
      </div>
      <figcaption className="mt-2 truncate text-xs text-fg-muted">{p.proofFile ?? "No file attached"}</figcaption>
    </figure>
  );
}

/** "To verify": list on the left, the slip and the matching invoice on the right. */
export function VerifyQueue({ rows, canManage }: { rows: PaymentRow[]; canManage: boolean }) {
  const a = useLedgerActions();
  const reduce = useReducedMotion();
  const [selected, setSelected] = useState<string | null>(rows[0]?.payment.id ?? null);
  const [done, setDone] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const current = rows.find((r) => r.payment.id === selected) ?? rows[0] ?? null;

  useEffect(() => {
    if (!rows.some((r) => r.payment.id === selected)) setSelected(rows[0]?.payment.id ?? null);
  }, [rows, selected]);

  if (!rows.length) return <EmptyState icon={CheckCircle2} title="Nothing to verify" description="Bank slips that schools upload wait here until someone checks them." />;

  const verify = (r: PaymentRow) => {
    setDone(r.payment.id);
    // Let the tick show before the row collapses.
    window.setTimeout(
      () =>
        a.verifyPayment.mutate(r.payment.id, {
          onSuccess: (p) => toast.success(`${formatMoney(p.amount)} from ${r.schoolName} verified.`),
          onError: (e) => (setDone(null), fail(e)),
        }),
      reduce ? 0 : 450,
    );
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
      <ul className="space-y-1.5" aria-label="Payments to verify">
        <AnimatePresence initial={false}>
          {rows.map((r) => (
            <motion.li key={r.payment.id} layout={!reduce} exit={reduce ? { opacity: 0 } : { opacity: 0, height: 0, marginTop: 0 }} transition={{ duration: DURATION.normal, ease: EASE_OUT }} className="overflow-hidden">
              <button
                type="button"
                onClick={() => setSelected(r.payment.id)}
                aria-current={current?.payment.id === r.payment.id}
                className={cn(
                  "flex w-full items-center gap-3 rounded-tile border px-3 py-2.5 text-left transition-colors duration-fast",
                  current?.payment.id === r.payment.id ? "border-primary bg-primary-soft/40" : "border-border hover:bg-surface-muted",
                  done === r.payment.id && "border-success bg-success-soft",
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-fg">{r.schoolName}</span>
                  <span className="block text-xs text-fg-muted">
                    {METHOD_LABEL[r.payment.method]} · {formatDate(r.payment.receivedAt.slice(0, 10))}
                  </span>
                </span>
                {done === r.payment.id ? (
                  <motion.span initial={reduce ? false : { scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex h-6 w-6 items-center justify-center rounded-pill bg-success text-primary-foreground">
                    <Check className="h-3.5 w-3.5" aria-label="Verified" />
                  </motion.span>
                ) : (
                  <Money amount={r.payment.amount} className="text-sm text-fg" />
                )}
              </button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>

      {current && (
        <Card className="bg-surface">
          <div className="grid gap-5 p-card md:grid-cols-2">
            <SlipPreview p={current.payment} />
            <div className="space-y-4">
              <dl className="grid grid-cols-2 gap-3">
                <Fact label="School">{current.schoolName}</Fact>
                <Fact label="Amount">
                  <Money amount={current.payment.amount} />
                </Fact>
                <Fact label="Uploaded">{formatDateTime(current.payment.receivedAt)}</Fact>
                <Fact label="For">{current.invoiceNumbers.map((n) => n.number).join(", ") || "—"}</Fact>
              </dl>
              {current.match ? (
                <p className="flex items-start gap-2 rounded-tile bg-success-soft px-3 py-2 text-sm text-success">
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  <span>
                    Matches <span className="font-mono font-medium">{current.match.number}</span> · {formatMoney(current.match.balance)}
                  </span>
                </p>
              ) : (
                <p className="rounded-tile bg-warning-soft px-3 py-2 text-sm text-warning">No open invoice has this exact amount. It will go to the oldest first; any extra becomes credit.</p>
              )}
              {canManage && (
                <div className="flex flex-wrap gap-2">
                  <Button shape="pill" loading={a.verifyPayment.isPending || done === current.payment.id} onClick={() => verify(current)}>
                    <Check aria-hidden />
                    Verify
                  </Button>
                  <Button variant="outline" shape="pill" onClick={() => setRejecting(true)}>
                    <X aria-hidden />
                    Reject
                  </Button>
                </div>
              )}
            </div>
          </div>
        </Card>
      )}

      <ReasonDialog
        open={rejecting}
        onOpenChange={setRejecting}
        title="Reject this bank slip?"
        description="The school is told why and asked to pay again. Nothing is marked paid."
        confirmLabel="Reject"
        danger
        loading={a.rejectPayment.isPending}
        suggestions={["The money hasn't reached our account", "The amount on the slip doesn't match", "The slip is unreadable", "Wrong account"]}
        onConfirm={(reason) =>
          current &&
          a.rejectPayment.mutate(
            { id: current.payment.id, reason },
            {
              onSuccess: () => {
                toast.success("Rejected. The school has been told.");
                setRejecting(false);
              },
              onError: fail,
            },
          )
        }
      />
    </div>
  );
}

/** Refund: amount + reason, then the 2-step code. */
export function RefundDialog({ payment, onClose }: { payment: Payment | null; onClose: () => void }) {
  const a = useLedgerActions();
  const gate = useCodeGate();
  const left = payment ? payment.amount - payment.refunded : 0;
  return (
    <>
      <ReasonDialog
        open={!!payment}
        onOpenChange={(o) => !o && onClose()}
        title={`Refund ${payment ? METHOD_LABEL[payment.method] : ""} payment`}
        description="The money goes back the way it came. The invoices it paid owe that amount again."
        confirmLabel="Refund"
        danger
        amount={{ label: "Amount to refund", initial: left, max: left }}
        suggestions={["Paid twice by mistake", "Cancelled within the refund window", "Overpaid"]}
        onConfirm={(reason, amount) => {
          const p = payment;
          onClose();
          if (p)
            gate.ask(`Refund ${formatMoney(amount)} to ${METHOD_LABEL[p.method]}`, () =>
              a.refundPayment.mutate({ id: p.id, amount, reason }, { onSuccess: () => toast.success(`${formatMoney(amount)} refunded.`), onError: fail }),
            );
        }}
      />
      {gate.dialog}
    </>
  );
}

/** Move a received payment onto other invoices of the same school. */
export function ReallocateDialog({ payment, onClose }: { payment: Payment | null; onClose: () => void }) {
  const a = useLedgerActions();
  const [chosen, setChosen] = useState<string[]>([]);
  useEffect(() => setChosen(payment?.allocations.map((x) => x.invoiceId) ?? []), [payment]);
  if (!payment) return null;
  const mine = new Map(payment.allocations.map((x) => [x.invoiceId, x.amount]));
  const open = oldestFirst(ledgerService.openInvoices(payment.schoolId).filter((i) => i.status !== "draft" && i.status !== "void"));
  const ids = new Set([...mine.keys(), ...open.map((i) => i.id)]);
  const list = [...ids].map((id) => ledgerService.invoice(id)?.invoice).filter((i): i is NonNullable<typeof i> => !!i);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Reallocate {formatMoney(payment.amount - payment.refunded)}</DialogTitle>
          <DialogDescription>Ticked invoices are paid first, then the oldest. Anything left becomes credit.</DialogDescription>
        </DialogHeader>
        <ul className="space-y-1.5">
          {list.map((i) => (
            <li key={i.id}>
              <label className="flex cursor-pointer items-center gap-3 rounded-tile border border-border px-3 py-2 hover:bg-surface-muted">
                <Checkbox checked={chosen.includes(i.id)} onCheckedChange={(v) => setChosen((c) => (v === true ? [...c, i.id] : c.filter((x) => x !== i.id)))} />
                <span className="min-w-0 flex-1 font-mono text-sm">{i.number}</span>
                <span className="text-right text-xs text-fg-muted tabular">
                  owes {formatMoney(i.balance + (mine.get(i.id) ?? 0))}
                </span>
              </label>
            </li>
          ))}
        </ul>
        <DialogFooter>
          <Button variant="outline" shape="pill" onClick={onClose}>
            Cancel
          </Button>
          <Button
            shape="pill"
            loading={a.reallocate.isPending}
            onClick={() =>
              a.reallocate.mutate(
                { id: payment.id, invoiceIds: chosen },
                {
                  onSuccess: () => {
                    toast.success("Payment reallocated.");
                    onClose();
                  },
                  onError: fail,
                },
              )
            }
          >
            Reallocate
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
