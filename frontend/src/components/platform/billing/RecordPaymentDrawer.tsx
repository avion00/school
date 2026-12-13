/**
 * "+ Record Payment": money that reached SchoolOS outside the online gateways
 * (bank, cheque, cash). Oldest open invoices are suggested first; the same
 * submit twice records one payment.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DateInput } from "@/components/ui/DateInput";
import { Drawer } from "@/components/ui/drawer";
import { EmptyState } from "@/components/ui/EmptyState";
import { FileDropzone, FileRow } from "@/components/ui/FileDropzone";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { AmountRow, Money } from "@/components/platform/billing/BillingBits";
import { METHOD_LABEL, newIdempotencyKey } from "@/components/platform/billing/ledgerMeta";
import { useSubscriptions } from "@/hooks/useBilling";
import { useLedgerActions } from "@/hooks/useBillingLedger";
import { allocate, oldestFirst, suggestInvoices } from "@/lib/billing/allocation";
import { moneyInput, parseMoney } from "@/lib/finance/money";
import { formatDate, formatMoney } from "@/lib/format";
import { ledgerService } from "@/services/platform/billingLedger";
import { today } from "@/services/platform/billingService";
import type { PaymentMethod } from "@/types/billing";

const METHODS: PaymentMethod[] = ["bank-transfer", "cheque", "cash", "esewa", "khalti", "fonepay", "connectips"];

export function RecordPaymentDrawer({ open, onOpenChange, schoolId: initialSchool, invoiceId }: { open: boolean; onOpenChange: (open: boolean) => void; schoolId?: string; invoiceId?: string }) {
  const subs = useSubscriptions().data ?? [];
  const { recordPayment } = useLedgerActions();
  const key = useRef(newIdempotencyKey());
  const [schoolId, setSchoolId] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("bank-transfer");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today());
  const [reference, setReference] = useState("");
  const [proof, setProof] = useState<File | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [tried, setTried] = useState(false);

  const open$ = useMemo(() => (schoolId ? oldestFirst(ledgerService.openInvoices(schoolId).filter((i) => i.status !== "draft" && i.status !== "void")) : []), [schoolId]);

  const pickSchool = (id: string, preferred?: string) => {
    setSchoolId(id);
    const list = id ? oldestFirst(ledgerService.openInvoices(id).filter((i) => i.status !== "draft" && i.status !== "void")) : [];
    const first = preferred ? list.filter((i) => i.id === preferred) : list.slice(0, 1);
    setChosen(first.map((i) => i.id));
    setAmount(first.length ? moneyInput(first.reduce((n, i) => n + i.balance, 0)) : "");
  };

  useEffect(() => {
    if (!open) return;
    key.current = newIdempotencyKey();
    setMethod("bank-transfer");
    setDate(today());
    setReference("");
    setProof(null);
    setTried(false);
    pickSchool(initialSchool ?? "", invoiceId);
  }, [open, initialSchool, invoiceId]);

  const paisa = parseMoney(amount);
  const plan = paisa && paisa > 0 ? allocate(paisa, open$, chosen) : null;
  const suggestion = paisa && paisa > 0 ? suggestInvoices(paisa, open$) : [];
  const valid = !!schoolId && !!paisa && paisa > 0 && (method === "cash" || !!reference.trim()) && date <= today();

  const toggle = (id: string, on: boolean) => {
    const next = on ? [...chosen, id] : chosen.filter((x) => x !== id);
    setChosen(next);
    const sum = open$.filter((i) => next.includes(i.id)).reduce((n, i) => n + i.balance, 0);
    if (sum) setAmount(moneyInput(sum));
  };

  const submit = () => {
    setTried(true);
    if (!valid || !paisa) return;
    recordPayment.mutate(
      { schoolId, method, amount: paisa, reference, date, invoiceIds: chosen, proofFile: proof?.name, idempotencyKey: key.current },
      {
        onSuccess: (p) => {
          const paid = p.allocations.length;
          toast.success(`${formatMoney(p.amount)} recorded${paid ? ` against ${paid} ${paid === 1 ? "invoice" : "invoices"}` : ""}${p.unallocated ? `, ${formatMoney(p.unallocated)} kept as credit` : ""}.`);
          onOpenChange(false);
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't record the payment."),
      },
    );
  };

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title="Record payment"
      description="Money received by bank, cheque or cash. Online payments record themselves."
      widthClassName="sm:max-w-lg"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" shape="pill" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button shape="pill" loading={recordPayment.isPending} onClick={submit}>
            Record {paisa ? formatMoney(paisa) : "payment"}
          </Button>
        </div>
      }
    >
      <div className="space-y-5 p-5">
        <FormField label="School" required error={tried && !schoolId ? "Choose a school." : undefined}>
          <PremiumSelect value={schoolId} onChange={(id) => pickSchool(id)} placeholder="Choose a school" options={subs.map((s) => ({ value: s.schoolId, label: s.schoolName }))} />
        </FormField>

        {schoolId && (
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-fg">Pays for</legend>
            {open$.length ? (
              <ul className="space-y-1.5">
                {open$.map((i) => {
                  const part = plan?.allocations.find((x) => x.invoiceId === i.id)?.amount ?? 0;
                  return (
                    <li key={i.id}>
                      <label className="flex cursor-pointer items-center gap-3 rounded-tile border border-border px-3 py-2 hover:bg-surface-muted">
                        <Checkbox checked={chosen.includes(i.id)} onCheckedChange={(v) => toggle(i.id, v === true)} />
                        <span className="min-w-0 flex-1">
                          <span className="block font-mono text-sm text-fg">{i.number}</span>
                          <span className={i.status === "overdue" ? "text-xs text-danger" : "text-xs text-fg-muted"}>Due {formatDate(i.dueDate)}</span>
                        </span>
                        <span className="text-right text-sm tabular">
                          <Money amount={i.balance} className="text-fg" />
                          {part > 0 && <span className="block text-2xs text-success">pays {formatMoney(part)}</span>}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState compact title="Nothing owed" description="The whole amount will be kept as credit for the next invoice." />
            )}
            {!chosen.length && suggestion.length > 0 && <p className="mt-1.5 text-xs text-fg-muted">Nothing ticked: it goes to the oldest invoices first.</p>}
          </fieldset>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Amount received" required error={tried && !(paisa && paisa > 0) ? "Enter the amount." : undefined}>
            <Input inputMode="decimal" className="tabular" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </FormField>
          <FormField label="Date received" required>
            <DateInput value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
          </FormField>
          <FormField label="Method">
            <PremiumSelect value={method} onChange={(v) => setMethod(v as PaymentMethod)} options={METHODS.map((m) => ({ value: m, label: METHOD_LABEL[m] }))} />
          </FormField>
          <FormField label={method === "cheque" ? "Cheque number" : "Reference"} required={method !== "cash"} error={tried && method !== "cash" && !reference.trim() ? "Enter the reference." : undefined}>
            <Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder={method === "bank-transfer" ? "Bank deposit or transfer ID" : ""} />
          </FormField>
        </div>

        <FormField label="Proof" hint="Deposit slip, cheque photo or bank statement line.">
          {proof ? (
            <FileRow name={proof.name} size={proof.size} onRemove={() => setProof(null)} />
          ) : (
            <FileDropzone compact accept=".jpg,.jpeg,.png,.pdf" maxBytes={5 * 1024 * 1024} onFiles={(f) => setProof(f[0] ?? null)} onError={(m) => toast.error(m)} hint="JPG, PNG or PDF · Max 5 MB" />
          )}
        </FormField>

        {plan && (
          <div className="space-y-1.5 rounded-tile bg-surface-muted p-4">
            {plan.allocations.map((x) => (
              <AmountRow key={x.invoiceId} label={open$.find((i) => i.id === x.invoiceId)?.number ?? ""} amount={<Money amount={x.amount} />} />
            ))}
            {plan.unallocated > 0 && <AmountRow label="Kept as credit" amount={<Money amount={plan.unallocated} />} tone="success" />}
          </div>
        )}
      </div>
    </Drawer>
  );
}
