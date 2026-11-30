import { useEffect, useState } from "react";
import { Archive, CalendarDays, Check, Lock, MoreVertical, Pencil, RefreshCw, Star, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { toast } from "sonner";

import { AutoChip, Money } from "@/components/finance/FinanceBits";
import { FEE_ICON, FREQUENCY_LABEL } from "@/components/finance/meta";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Dropdown } from "@/components/ui/Dropdown";
import { FormField } from "@/components/ui/form-field";
import { IconButton } from "@/components/ui/icon-button";
import { IconTile } from "@/components/ui/IconTile";
import { Input } from "@/components/ui/input";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { StatusChip } from "@/components/ui/StatusChip";
import { Switch } from "@/components/ui/switch";
import { useSaveCategory } from "@/hooks/finance/useFinance";
import { parseMoney } from "@/lib/finance/money";
import { formatMoney, currencySymbol } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { BillingCycle, FeeCategory, FeeFrequency, FeeIconKey, StructurePreview } from "@/types/finance";

export function CategoryList({
  categories,
  selected,
  onSelect,
  onEdit,
  onArchive,
}: {
  categories: FeeCategory[];
  selected: string;
  onSelect: (id: string) => void;
  onEdit: (category: FeeCategory) => void;
  onArchive: (category: FeeCategory) => void;
}) {
  return (
    <Card title="Fee Categories" icon={Wallet} className="h-full">
      <ul className="divide-y divide-border">
        {categories.map((c) => {
          const meta = FEE_ICON[c.icon];
          const on = c.id === selected;
          return (
            <li key={c.id} className={cn("flex items-center gap-2 rounded-tile px-2 transition-colors duration-fast", on && "bg-primary-soft")}>
              <button type="button" aria-pressed={on} onClick={() => onSelect(on ? "" : c.id)} className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 rounded-control py-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
                <IconTile icon={meta.icon} tone={meta.tone} size="sm" />
                <span className="min-w-[6rem] flex-1 text-sm font-medium text-fg">{c.name}</span>
                <StatusChip tone={c.frequency === "monthly" ? "success" : "warning"}>{FREQUENCY_LABEL[c.frequency]}</StatusChip>
                <StatusChip tone={c.optional ? "info" : "neutral"}>{c.optional ? "Optional" : "Regular"}</StatusChip>
              </button>
              <Dropdown
                onSelect={(v) => (v === "edit" ? onEdit(c) : onArchive(c))}
                items={[
                  { value: "edit" as const, label: "Edit", icon: Pencil },
                  // Tuition is what concessions are calculated on, so it stays.
                  ...(c.id === "tuition" ? [] : [{ value: "archive" as const, label: "Stop billing", icon: Archive, tone: "danger" as const, separated: true }]),
                ]}
                trigger={<IconButton icon={MoreVertical} size="xs" label={`Actions for ${c.name}`} />}
              />
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

const ICON_CHOICES: { value: FeeIconKey; label: string }[] = (["tuition", "admission", "exam", "transport", "computer", "library", "sports", "hostel", "other"] as const).map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) }));

/** Add or edit a fee category. */
export function CategoryDialog({ open, category, onOpenChange }: { open: boolean; category: FeeCategory | null; onOpenChange: (open: boolean) => void }) {
  const save = useSaveCategory();
  const [name, setName] = useState("");
  const [frequency, setFrequency] = useState<FeeFrequency>("monthly");
  const [optional, setOptional] = useState(false);
  const [icon, setIcon] = useState<FeeIconKey>("other");
  const [amount, setAmount] = useState("");
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (!open) return;
    setName(category?.name ?? "");
    setFrequency(category?.frequency ?? "monthly");
    setOptional(category?.optional ?? false);
    setIcon(category?.icon ?? "other");
    setAmount("");
    setTouched(false);
  }, [open, category]);
  const parsed = amount.trim() ? parseMoney(amount) : 0;
  const nameError = !name.trim() ? "Give the fee a name." : undefined;
  const amountError = parsed === null ? "Enter an amount like 1,200." : undefined;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-card border-border bg-surface">
        <form
          noValidate
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            setTouched(true);
            if (nameError || amountError) return;
            save.mutate(
              { id: category?.id, name, frequency, optional, icon, amount: category ? undefined : (parsed ?? 0) },
              {
                onSuccess: () => {
                  toast.success(`${name.trim()} saved.`);
                  onOpenChange(false);
                },
              },
            );
          }}
        >
          <DialogHeader>
            <DialogTitle>{category ? `Edit ${category.name}` : "Add Fee Category"}</DialogTitle>
            <DialogDescription>Changes apply to invoices generated from now on.</DialogDescription>
          </DialogHeader>
          <FormField label="Name" required error={touched ? nameError : undefined}>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Science Lab Fee" />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Billed">
              <PremiumSelect aria-label="Billed" value={frequency} onChange={(v) => setFrequency(v as FeeFrequency)} options={Object.entries(FREQUENCY_LABEL).map(([value, label]) => ({ value, label }))} />
            </FormField>
            <FormField label="Icon">
              <PremiumSelect aria-label="Icon" value={icon} onChange={(v) => setIcon(v as FeeIconKey)} options={ICON_CHOICES} />
            </FormField>
          </div>
          <label className="flex items-center justify-between gap-3 text-sm text-fg">
            <span>
              Optional
              <span className="block text-xs text-fg-muted">Billed only to students it is assigned to.</span>
            </span>
            <Switch checked={optional} onCheckedChange={setOptional} aria-label="Optional fee" />
          </label>
          {!category && (
            <FormField label={`Amount for every class (${currencySymbol()})`} hint="Adjust single classes in the table afterwards." error={amountError}>
              <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" className="text-right tabular" />
            </FormField>
          )}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" shape="pill" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" shape="pill" loading={save.isPending}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** The academic year's twelve billing months, with the exam fee months marked. */
export function BillingScheduleCard({ schedule, billingDay }: { schedule: BillingCycle[]; billingDay: number }) {
  const nth = billingDay === 1 ? "1st" : billingDay === 2 ? "2nd" : billingDay === 3 ? "3rd" : `${billingDay}th`;
  return (
    <Card title="Billing Schedule" icon={CalendarDays} className="h-full" wrapHeader actions={<AutoChip rule={`invoices on the ${nth} of each month`} />}>
      <div className="overflow-x-auto scrollbar-none">
        <ol className="grid min-w-[40rem] grid-cols-12">
          {schedule.map((m, i) => (
            <li key={m.month} className="relative flex flex-col items-center gap-1 text-center" aria-current={m.status === "current" ? "step" : undefined}>
              {i > 0 && <span aria-hidden className={cn("absolute right-1/2 top-2.5 h-0.5 w-full", m.status === "upcoming" ? "bg-border" : "bg-primary-light")} />}
              <span
                className={cn(
                  "relative z-10 flex h-5 w-5 items-center justify-center rounded-pill border-2",
                  m.status === "done" ? "border-primary bg-primary text-primary-foreground" : m.status === "current" ? "border-primary bg-surface ring-4 ring-primary/15" : "border-border bg-surface",
                )}
              >
                {m.status === "done" && <Check className="h-3 w-3" aria-hidden />}
              </span>
              <span className={cn("text-xs font-medium", m.status === "current" ? "text-primary" : "text-fg")}>{m.bsLabel}</span>
              <span className="text-xs text-fg-muted">{m.label}</span>
              <span className="sr-only">{m.status === "done" ? "billed" : m.status === "current" ? "current month" : "upcoming"}</span>
              {m.term && (
                <span className="mt-1 flex flex-col items-center gap-1 text-xs text-fg">
                  <span aria-hidden className="h-3 w-px bg-info" />
                  <IconTile icon={Star} tone="info" size="sm" round />
                  {m.term}
                  <br />
                  Exam Fee
                </span>
              )}
            </li>
          ))}
        </ol>
      </div>
    </Card>
  );
}

/** What the unsaved amounts would change, before anything is saved. */
export function ChangePreviewCard({
  preview,
  pending,
  fromLabel,
  onDiscard,
  onSave,
  saving,
}: {
  preview: StructurePreview | null;
  pending: boolean;
  fromLabel: string;
  onDiscard: () => void;
  onSave: () => void;
  saving: boolean;
}) {
  const changes = preview?.changes ?? [];
  const total = preview?.monthlyDifference ?? 0;
  const signed = (n: number) => `${n > 0 ? "+" : ""}${formatMoney(n)}`;
  const Icon = total < 0 ? TrendingDown : TrendingUp;
  return (
    <Card title="Change Preview" icon={RefreshCw} className="h-full">
      <div className="flex h-full flex-col gap-3">
        <div aria-live="polite">
          {changes.length === 0 ? (
            <p className="rounded-tile bg-surface-muted p-4 text-sm text-fg-muted">{pending ? "Working out the effect…" : "Turn on Edit and change an amount to see who it affects before saving."}</p>
          ) : (
            <div className="flex gap-3 rounded-tile bg-primary-soft p-3">
              <IconTile icon={Icon} tone="success" round />
              <div className="min-w-0 text-sm text-fg">
                {changes.length === 1 ? (
                  <p className="font-semibold">
                    {changes[0].amount > changes[0].from ? "Increasing" : "Reducing"} {changes[0].className} {changes[0].categoryName.replace(/ Fee$/, "").toLowerCase()} from {formatMoney(changes[0].from)} to {formatMoney(changes[0].amount)}
                  </p>
                ) : (
                  <>
                    <p className="font-semibold">{changes.length} amounts change</p>
                    <ul className="my-1 max-h-28 space-y-0.5 overflow-y-auto text-xs">
                      {changes.map((c) => (
                        <li key={`${c.classId}-${c.categoryId}`} className="flex justify-between gap-3">
                          <span>
                            {c.className} · {c.categoryName}
                          </span>
                          <span className="tabular">
                            <Money amount={c.from} /> → <Money amount={c.amount} />
                          </span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                <p>
                  affects {preview!.students} students · {signed(total)} per month · applies from {fromLabel}
                </p>
              </div>
            </div>
          )}
        </div>
        <div className="mt-auto grid grid-cols-2 gap-3">
          <Button variant="outline-primary" shape="pill" size="lg" onClick={onDiscard} disabled={!pending && changes.length === 0}>
            Discard
          </Button>
          <Button shape="pill" size="lg" onClick={onSave} disabled={changes.length === 0} loading={saving}>
            Save &amp; Schedule
          </Button>
        </div>
        <p className="flex items-center justify-center gap-1.5 text-xs text-fg-muted">
          <Lock className="h-3.5 w-3.5" aria-hidden />
          Existing invoices are not changed · Audit logged
        </p>
      </div>
    </Card>
  );
}
