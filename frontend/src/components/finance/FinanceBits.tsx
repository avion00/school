import { useEffect, useState, type ReactNode } from "react";

import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CountUp } from "@/components/ui/CountUp";
import { moneyInput, parseMoney } from "@/lib/finance/money";
import { formatMoney } from "@/lib/format";
import { DURATION } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { Paisa } from "@/types/finance";

export { AutoChip } from "@/components/ui/AutoChip";

/** An amount: tabular figures, never wrapped. Right-align the column that holds it. */
export function Money({ amount, compact, className }: { amount: Paisa; compact?: boolean; className?: string }) {
  return <span className={cn("whitespace-nowrap tabular", className)}>{formatMoney(amount, { compact })}</span>;
}

/** A total that rolls to its new value; it always ends on the exact amount. */
export function RollingMoney({ amount, className }: { amount: Paisa; className?: string }) {
  return <CountUp value={amount} duration={DURATION.normal} format={(n) => formatMoney(Math.abs(n - amount) < 1 ? amount : Math.round(n / 100) * 100)} className={cn("tabular", className)} />;
}

/** Something the system did by itself, with the rule that made it do it. */
export function StudentCell({ name, detail, photoUrl, children, size = "sm" }: { name: string; detail?: ReactNode; photoUrl?: string | null; children?: ReactNode; size?: "sm" | "md" | "lg" }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <PersonAvatar name={name} src={photoUrl ?? undefined} size={size} />
      <div className="min-w-0">
        <p className="truncate text-body font-medium text-fg">{name}</p>
        {detail && <p className="truncate text-xs text-fg-muted">{detail}</p>}
        {children}
      </div>
    </div>
  );
}

/** Label on the left, amount on the right (totals, summaries). */
export function AmountRow({ label, amount, strong, tone, className }: { label: ReactNode; amount: ReactNode; strong?: boolean; tone?: "success" | "danger"; className?: string }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-3", strong ? "text-base font-semibold text-fg" : "text-sm text-fg", className)}>
      <span>{label}</span>
      <span className={cn("text-right tabular", tone === "success" && "text-success", tone === "danger" && "text-danger")}>{amount}</span>
    </div>
  );
}

/**
 * Asks why before something that must be explained (void, refund, waiver).
 * With `amount`, also asks how much. The dialog stays open if the action fails.
 */
export function ReasonDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  danger,
  amount,
  loading,
  onConfirm,
  suggestions = [],
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  /** Ask for an amount too, up to `max`. */
  amount?: { label: string; initial: Paisa; max: Paisa };
  loading?: boolean;
  onConfirm: (reason: string, amount: Paisa) => void;
  suggestions?: string[];
}) {
  const [reason, setReason] = useState("");
  const [text, setText] = useState("");
  const [touched, setTouched] = useState(false);
  const initial = amount?.initial;
  useEffect(() => {
    if (!open) return;
    setReason("");
    setTouched(false);
    setText(initial === undefined ? "" : moneyInput(initial));
  }, [open, initial]);
  const value = amount ? parseMoney(text) : 0;
  const amountError = amount && (value === null || value <= 0 || value > amount.max) ? `Enter up to ${formatMoney(amount.max)}.` : undefined;
  const reasonError = !reason.trim() ? "A reason is required." : undefined;
  return (
    <Dialog open={open} onOpenChange={(o) => !loading && onOpenChange(o)}>
      <DialogContent className="max-w-md rounded-card border-border bg-surface">
        <form
          className="space-y-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setTouched(true);
            if (!reasonError && !amountError) onConfirm(reason.trim(), value ?? 0);
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
          {amount && (
            <FormField label={amount.label} required error={touched || text ? amountError : undefined}>
              <Input inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} className="text-right tabular" />
            </FormField>
          )}
          <FormField label="Reason" required error={touched ? reasonError : undefined}>
            <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why?" />
          </FormField>
          {suggestions.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {suggestions.map((s) => (
                <Button key={s} type="button" variant="outline" size="xs" shape="pill" onClick={() => setReason(s)}>
                  {s}
                </Button>
              ))}
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" shape="pill" onClick={() => onOpenChange(false)} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" shape="pill" variant={danger ? "danger" : "primary"} loading={loading}>
              {confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
