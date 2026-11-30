import { useEffect, useState } from "react";
import { toast } from "sonner";

import { METHOD_IDS, EXPENSE_CATEGORY } from "@/components/finance/meta";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { DateInput } from "@/components/ui/DateInput";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FileDropzone, FileRow } from "@/components/ui/FileDropzone";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { Switch } from "@/components/ui/switch";
import { useDiscardDraft, useRecordExpense, useSubmitDraft } from "@/hooks/finance/useFinance";
import { moneyInput, parseMoney } from "@/lib/finance/money";
import { formatMoney, currencySymbol } from "@/lib/format";
import { PAYMENT_METHOD } from "@/lib/finance/paymentMethods";
import type { Attachment, Expense, ExpenseCategoryId, PaymentMethodId } from "@/types/finance";

const MAX_BYTES = 5 * 1024 * 1024;

/**
 * Record an expense, or review a draft that automation prepared. Above the
 * limit it is sent for approval instead of being booked.
 */
export function ExpenseDialog({ open, draft, today, threshold, onOpenChange }: { open: boolean; draft: Expense | null; today: string; threshold: number; onOpenChange: (open: boolean) => void }) {
  const record = useRecordExpense();
  const submitDraft = useSubmitDraft();
  const discard = useDiscardDraft();
  const [date, setDate] = useState(today);
  const [categoryId, setCategory] = useState<ExpenseCategoryId>("utilities");
  const [description, setDescription] = useState("");
  const [vendor, setVendor] = useState("");
  const [amountText, setAmountText] = useState("");
  const [method, setMethod] = useState<PaymentMethodId>("bank");
  const [attachment, setAttachment] = useState<Attachment | null>(null);
  const [recurring, setRecurring] = useState(false);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDate(draft?.date ?? today);
    setCategory(draft?.categoryId ?? "utilities");
    setDescription(draft?.description ?? "");
    setVendor(draft?.vendor ?? "");
    setAmountText(draft ? moneyInput(draft.amount) : "");
    setMethod(draft?.method ?? "bank");
    setAttachment(draft?.attachment ?? null);
    setRecurring(false);
    setTouched(false);
  }, [open, draft, today]);

  const amount = parseMoney(amountText);
  const errors = {
    date: !date || date > today ? "Today or earlier." : undefined,
    description: !description.trim() ? "Describe the expense." : undefined,
    vendor: !vendor.trim() ? "Who was paid?" : undefined,
    amount: !amount ? "Enter an amount greater than zero." : undefined,
  };
  const invalid = Object.values(errors).some(Boolean);
  const over = Boolean(amount && amount > threshold);
  const busy = record.isPending || submitDraft.isPending;

  const done = (expense: Expense) => {
    toast.success(expense.status === "pending" ? "Sent for approval." : "Expense recorded.");
    onOpenChange(false);
  };
  const submit = () => {
    setTouched(true);
    if (invalid || !amount) return;
    const fields = { date, categoryId, description, vendor, amount, method, attachment };
    if (draft) submitDraft.mutate({ id: draft.id, patch: fields }, { onSuccess: done });
    else record.mutate({ ...fields, recurring }, { onSuccess: done });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] max-w-lg overflow-y-auto rounded-card border-border bg-surface">
        <form
          noValidate
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <DialogHeader>
            <DialogTitle>{draft ? "Review draft" : "Record Expense"}</DialogTitle>
            <DialogDescription>{draft ? "Prepared automatically. Check the amount and add the bill." : "Expenses are kept on record; they are never deleted."}</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Date" required error={touched ? errors.date : undefined}>
              <DateInput value={date} max={today} onChange={(e) => setDate(e.target.value)} />
            </FormField>
            <FormField label="Category">
              <PremiumSelect aria-label="Category" value={categoryId} onChange={(v) => setCategory(v as ExpenseCategoryId)} options={Object.entries(EXPENSE_CATEGORY).map(([value, c]) => ({ value, label: c.label }))} />
            </FormField>
          </div>
          <FormField label="Description" required error={touched ? errors.description : undefined}>
            <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What was it for?" />
          </FormField>
          <FormField label="Vendor / Payee" required error={touched ? errors.vendor : undefined}>
            <Input value={vendor} onChange={(e) => setVendor(e.target.value)} />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label={`Amount (${currencySymbol()})`} required error={touched ? errors.amount : undefined}>
              <Input inputMode="decimal" value={amountText} onChange={(e) => setAmountText(e.target.value)} placeholder="0" className="text-right tabular" />
            </FormField>
            <FormField label="Paid via">
              <PremiumSelect aria-label="Paid via" value={method} onChange={(v) => setMethod(v as PaymentMethodId)} options={METHOD_IDS.map((m) => ({ value: m, label: PAYMENT_METHOD[m].label }))} />
            </FormField>
          </div>
          {attachment ? (
            <FileRow name={attachment.name} size={attachment.size} onRemove={() => setAttachment(null)} />
          ) : (
            <FileDropzone compact accept=".pdf,.jpg,.jpeg,.png" maxBytes={MAX_BYTES} onError={(m) => toast.error(m)} onFiles={([f]) => setAttachment({ name: f.name, size: f.size, url: URL.createObjectURL(f) })} hint="Bill or receipt · PDF or photo · up to 5 MB" />
          )}
          {!draft && (
            <label className="flex items-center justify-between gap-3 text-sm text-fg">
              <span>
                Repeats monthly
                <span className="block text-xs text-fg-muted">A draft is prepared for you before each due date.</span>
              </span>
              <Switch checked={recurring} onCheckedChange={setRecurring} aria-label="Repeats monthly" />
            </label>
          )}
          <div aria-live="polite">
            {over && (
              <Callout tone="warning">
                Above {formatMoney(threshold)}: it waits for approval before it counts as spent.
              </Callout>
            )}
          </div>
          <DialogFooter className="gap-2">
            {draft && (
              <Button
                type="button"
                variant="ghost"
                shape="pill"
                className="mr-auto text-danger"
                loading={discard.isPending}
                onClick={() =>
                  discard.mutate(draft.id, {
                    onSuccess: () => {
                      toast.success("Skipped this time.");
                      onOpenChange(false);
                    },
                  })
                }
              >
                Skip this time
              </Button>
            )}
            <Button type="button" variant="outline" shape="pill" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" shape="pill" loading={busy}>
              {over ? "Send for approval" : draft ? "Book expense" : "Record"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
