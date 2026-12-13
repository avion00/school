/** Send, void (reason + 2-step code) and credit note for one invoice. */
import { useState } from "react";
import { Mail, MessageSquare, Send } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ReasonDialog } from "@/components/finance/FinanceBits";
import { useCodeGate } from "@/components/platform/useCodeGate";
import { useLedgerActions } from "@/hooks/useBillingLedger";
import { formatMoney } from "@/lib/format";
import type { Invoice } from "@/types/billing";

export type InvoiceAction = "send" | "void" | "credit" | null;

const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : "Something went wrong.");

export function InvoiceDialogs({ invoice, action, onClose }: { invoice: Invoice | null; action: InvoiceAction; onClose: () => void }) {
  const a = useLedgerActions();
  const gate = useCodeGate();
  const [channels, setChannels] = useState<("email" | "sms")[]>(["email"]);
  if (!invoice) return gate.dialog;
  const toggle = (c: "email" | "sms", on: boolean) => setChannels((cs) => (on ? [...new Set([...cs, c])] : cs.filter((x) => x !== c)));
  const creditable = invoice.total - invoice.credited;

  return (
    <>
      <Dialog open={action === "send"} onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Send {invoice.number}</DialogTitle>
            <DialogDescription>
              {invoice.billTo.schoolName} gets the invoice with a link to pay {formatMoney(invoice.balance || invoice.total)}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {(
              [
                ["email", Mail, "Email", invoice.billTo.email],
                ["sms", MessageSquare, "SMS", invoice.billTo.phone],
              ] as const
            ).map(([c, Icon, label, to]) => (
              <label key={c} className="flex cursor-pointer items-center gap-3 rounded-tile border border-border px-3 py-2.5 hover:bg-surface-muted">
                <Checkbox checked={channels.includes(c)} onCheckedChange={(v) => toggle(c, v === true)} />
                <Icon className="h-4 w-4 text-fg-muted" aria-hidden />
                <span className="text-sm font-medium text-fg">{label}</span>
                <span className="ml-auto truncate text-xs text-fg-muted">{to || "Not on file"}</span>
              </label>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" shape="pill" onClick={onClose}>
              Cancel
            </Button>
            <Button
              shape="pill"
              disabled={!channels.length}
              loading={a.send.isPending}
              onClick={() =>
                a.send.mutate(
                  { id: invoice.id, channels },
                  {
                    onSuccess: (to) => {
                      toast.success(`${invoice.number} sent to ${to}.`);
                      onClose();
                    },
                    onError: fail,
                  },
                )
              }
            >
              <Send aria-hidden />
              Send
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ReasonDialog
        open={action === "void"}
        onOpenChange={(o) => !o && onClose()}
        title={`Void ${invoice.number}?`}
        description="The invoice stays on record with its number, marked void. It can't be changed or reissued; make a new invoice if something is still owed."
        confirmLabel="Void invoice"
        danger
        loading={a.voidInvoice.isPending}
        suggestions={["Issued in error", "Duplicate invoice", "Wrong school", "Plan changed before payment"]}
        onConfirm={(reason) => {
          onClose();
          gate.ask(`Void ${invoice.number}`, () =>
            a.voidInvoice.mutate({ id: invoice.id, reason }, { onSuccess: () => toast.success(`${invoice.number} is void.`), onError: fail }),
          );
        }}
      />

      <ReasonDialog
        open={action === "credit"}
        onOpenChange={(o) => !o && onClose()}
        title={`Credit note on ${invoice.number}`}
        description="A numbered credit note reduces what the school owes. Anything already paid beyond the new total becomes credit for their next invoice."
        confirmLabel="Issue credit note"
        amount={{ label: "Amount to credit", initial: Math.min(invoice.balance || creditable, creditable), max: creditable }}
        loading={a.creditNote.isPending}
        suggestions={["Service credit", "Price agreed after issue", "Goodwill", "Billed for too many students"]}
        onConfirm={(reason, amount) =>
          a.creditNote.mutate(
            { id: invoice.id, amount, reason },
            {
              onSuccess: (n) => {
                toast.success(`Credit note ${n.number} issued.`);
                onClose();
              },
              onError: fail,
            },
          )
        }
      />
      {gate.dialog}
    </>
  );
}
