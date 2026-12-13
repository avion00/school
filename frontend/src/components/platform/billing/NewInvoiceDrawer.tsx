/** "+ New Invoice": school, type, lines (VAT per line), discount, due date, notes → Save draft / Issue. */
import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/DateInput";
import { Drawer } from "@/components/ui/drawer";
import { FormField } from "@/components/ui/form-field";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { AmountRow, Money } from "@/components/platform/billing/BillingBits";
import { ledgerPaths } from "@/components/platform/billing/ledgerMeta";
import { useSubscriptions } from "@/hooks/useBilling";
import { useLedgerActions } from "@/hooks/useBillingLedger";
import { invoiceTotals } from "@/lib/billing/invoicing";
import { addDays } from "@/lib/billing/dates";
import { moneyInput, parseMoney } from "@/lib/finance/money";
import { billingState } from "@/services/platform/billingStore";
import { today } from "@/services/platform/billingService";
import type { InvoiceType } from "@/types/billing";

type Line = { key: number; description: string; qty: string; price: string; taxable: boolean };
const TYPES: { value: Extract<InvoiceType, "add-on" | "setup" | "manual">; label: string }[] = [
  { value: "add-on", label: "Add-on" },
  { value: "setup", label: "Setup" },
  { value: "manual", label: "Manual" },
];

let seq = 1;
const blank = (description = "", price = ""): Line => ({ key: seq++, description, qty: "1", price, taxable: true });

export function NewInvoiceDrawer({ open, onOpenChange, schoolId: initialSchool }: { open: boolean; onOpenChange: (open: boolean) => void; schoolId?: string }) {
  const navigate = useNavigate();
  const subs = useSubscriptions().data ?? [];
  const a = useLedgerActions();
  const [schoolId, setSchoolId] = useState("");
  const [type, setType] = useState<(typeof TYPES)[number]["value"]>("add-on");
  const [lines, setLines] = useState<Line[]>([blank()]);
  const [discount, setDiscount] = useState("");
  const [due, setDue] = useState("");
  const [notes, setNotes] = useState("");
  const [tried, setTried] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSchoolId(initialSchool ?? "");
    setType("add-on");
    setLines([blank()]);
    setDiscount("");
    setDue(addDays(today(), billingState().settings.paymentTermsDays));
    setNotes("");
    setTried(false);
  }, [open, initialSchool]);

  const addOns = billingState().addOns.filter((x) => x.status === "active");
  const parsed = lines.map((l) => {
    const qty = Number(l.qty);
    const price = parseMoney(l.price);
    return { ...l, qtyN: qty, priceN: price, amount: Number.isFinite(qty) && price !== null ? Math.round(qty * price) : 0 };
  });
  const totals = useMemo(() => invoiceTotals(parsed, parseMoney(discount) ?? 0, billingState().settings.vatRate), [parsed, discount]);
  const valid = !!schoolId && parsed.some((l) => l.description.trim()) && parsed.every((l) => !l.description.trim() || (l.qtyN > 0 && l.priceN !== null)) && totals.total > 0 && !!due;

  const patch = (key: number, p: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...p } : l)));
  const input = () => ({
    schoolId,
    type,
    dueDate: due,
    notes: notes.trim(),
    discount: parseMoney(discount) ?? 0,
    lines: parsed.filter((l) => l.description.trim()).map((l) => ({ description: l.description.trim(), qty: l.qtyN, unitPrice: l.priceN!, taxable: l.taxable })),
  });
  const submit = (issueNow: boolean) => {
    setTried(true);
    if (!valid) return;
    const done = (id: string, msg: string) => {
      toast.success(msg);
      onOpenChange(false);
      navigate(ledgerPaths.invoice(id));
    };
    const onError = (e: unknown) => toast.error(e instanceof Error ? e.message : "Couldn't save the invoice.");
    if (issueNow) a.createAndIssue.mutate(input(), { onSuccess: (inv) => done(inv.id, `Invoice ${inv.number} issued.`), onError });
    else a.saveDraft.mutate({ id: null, input: input() }, { onSuccess: (inv) => done(inv.id, "Draft saved."), onError });
  };

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title="New invoice"
      description="Add-ons, setup or anything agreed by hand. Subscription renewals are invoiced automatically."
      widthClassName="sm:max-w-2xl"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-fg-muted">
            Total <Money amount={totals.total} className="ml-1 text-base font-semibold text-fg" />
          </p>
          <div className="flex gap-2">
            <Button variant="outline" shape="pill" loading={a.saveDraft.isPending} onClick={() => submit(false)}>
              Save draft
            </Button>
            <Button shape="pill" loading={a.createAndIssue.isPending} onClick={() => submit(true)}>
              Issue invoice
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-5 p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="School" required error={tried && !schoolId ? "Choose a school." : undefined}>
            <PremiumSelect value={schoolId} onChange={setSchoolId} placeholder="Choose a school" options={subs.map((s) => ({ value: s.schoolId, label: s.schoolName }))} />
          </FormField>
          <FormField label="Type">
            <SegmentedControl ariaLabel="Invoice type" semantics="radio" value={type} onChange={(v) => setType(v as typeof type)} options={TYPES} />
          </FormField>
        </div>

        <fieldset className="space-y-2">
          <div className="flex items-center justify-between">
            <legend className="text-sm font-medium text-fg">Lines</legend>
            {addOns.length > 0 && (
              <PremiumSelect
                size="pill"
                value=""
                placeholder="Add from catalogue"
                onChange={(id) => {
                  const x = addOns.find((o) => o.id === id);
                  if (x) setLines((ls) => [...ls.filter((l) => l.description.trim() || l.price), blank(x.name, moneyInput(x.price))]);
                }}
                options={addOns.map((x) => ({ value: x.id, label: x.name }))}
              />
            )}
          </div>
          <div className="space-y-2">
            {parsed.map((l, i) => (
              <div key={l.key} className="grid grid-cols-[1fr_4.5rem_7rem_auto_auto] items-center gap-2">
                <Input aria-label={`Line ${i + 1} description`} placeholder="Description" value={l.description} onChange={(e) => patch(l.key, { description: e.target.value })} />
                <Input aria-label={`Line ${i + 1} quantity`} inputMode="decimal" className="text-right tabular" value={l.qty} onChange={(e) => patch(l.key, { qty: e.target.value })} aria-invalid={tried && !!l.description.trim() && !(l.qtyN > 0)} />
                <Input aria-label={`Line ${i + 1} price`} inputMode="decimal" placeholder="Price" className="text-right tabular" value={l.price} onChange={(e) => patch(l.key, { price: e.target.value })} aria-invalid={tried && !!l.description.trim() && l.priceN === null} />
                <label className="flex items-center gap-1.5 text-xs text-fg-muted">
                  <Switch checked={l.taxable} onCheckedChange={(v) => patch(l.key, { taxable: v })} aria-label={`Line ${i + 1}: charge VAT`} />
                  VAT
                </label>
                <IconButton icon={Trash2} label={`Remove line ${i + 1}`} disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} />
              </div>
            ))}
          </div>
          <Button variant="ghost" size="sm" shape="pill" onClick={() => setLines((ls) => [...ls, blank()])}>
            <Plus aria-hidden />
            Add line
          </Button>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Discount" hint="Taken off before VAT.">
            <Input inputMode="decimal" placeholder="0" className="tabular" value={discount} onChange={(e) => setDiscount(e.target.value)} />
          </FormField>
          <FormField label="Due date" required>
            <DateInput value={due} min={today()} onChange={(e) => setDue(e.target.value)} />
          </FormField>
        </div>
        <FormField label="Notes" hint="Printed on the invoice.">
          <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </FormField>

        <div className="space-y-1.5 rounded-tile bg-surface-muted p-4">
          <AmountRow label="Subtotal" amount={<Money amount={totals.subtotal} />} />
          {totals.discount > 0 && <AmountRow label="Discount" amount={<Money amount={-totals.discount} />} tone="success" />}
          <AmountRow label="Taxable amount" amount={<Money amount={totals.taxableAmount} />} />
          <AmountRow label="VAT 13%" amount={<Money amount={totals.vatAmount} />} />
          <AmountRow strong label="Total" amount={<Money amount={totals.total} />} />
        </div>
      </div>
    </Drawer>
  );
}
