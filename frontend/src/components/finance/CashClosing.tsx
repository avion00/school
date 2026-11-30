import { useState } from "react";
import { CheckCircle2, Lock, Wallet } from "lucide-react";
import { toast } from "sonner";

import { Money } from "@/components/finance/FinanceBits";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useCashDay, useCloseDay } from "@/hooks/finance/useFinance";
import { formatClock, formatDate } from "@/lib/finance/calendar";
import { parseMoney } from "@/lib/finance/money";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CashDay, Paisa } from "@/types/finance";

function Figure({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-0 px-3 text-center first:pl-0 last:pr-0", className)}>
      <p className="text-xs text-fg-muted">{label}</p>
      <p className="text-lg font-semibold tabular text-fg">{children}</p>
    </div>
  );
}

/** Difference between counted and expected cash: green only when there is none. */
function Difference({ value }: { value: Paisa | null }) {
  return (
    <span aria-live="polite" className={cn("inline-flex items-center gap-1 transition-colors duration-normal", value === 0 ? "text-success" : value === null ? "text-fg-muted" : "text-danger")}>
      {value === null ? "—" : `${value > 0 ? "+" : ""}${formatMoney(value)}`}
      {value === 0 && <CheckCircle2 className="h-4 w-4" aria-hidden />}
      <span className="sr-only">{value === null ? "not counted yet" : value === 0 ? "no difference" : value > 0 ? "more cash than expected" : "cash is short"}</span>
    </span>
  );
}

function ClosingForm({ day, onClosed }: { day: CashDay; onClosed?: () => void }) {
  const close = useCloseDay();
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const [confirming, setConfirming] = useState(false);
  const closing = day.closing;
  const counted = text.trim() ? parseMoney(text) : null;
  const difference = closing ? closing.difference : counted === null ? null : counted - day.expected;
  const needsNote = difference !== null && difference !== 0;
  const ready = counted !== null && (!needsNote || note.trim().length > 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 divide-x divide-border rounded-tile border border-border py-3">
        <Figure label="Expected Cash">
          <Money amount={day.expected} />
        </Figure>
        <Figure label="Counted">{closing ? <Money amount={closing.counted} /> : counted === null ? "—" : <Money amount={counted} />}</Figure>
        <Figure label="Difference">
          <Difference value={difference} />
        </Figure>
      </div>
      {closing ? (
        <div className="rounded-tile bg-success-soft px-4 py-3 text-center text-sm font-medium text-success" role="status">
          <Lock className="mr-1.5 inline h-4 w-4 align-text-bottom" aria-hidden />
          Closed by {closing.closedBy} · {formatClock(closing.closedAt)}
          {closing.note && <span className="mt-1 block text-xs font-normal">{closing.note}</span>}
        </div>
      ) : (
        <form
          className="space-y-3"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (ready) setConfirming(true);
          }}
        >
          <FormField label="Cash counted in the drawer" required error={text && counted === null ? "Enter an amount like 42,000." : undefined}>
            <Input inputMode="decimal" placeholder="0" value={text} onChange={(e) => setText(e.target.value)} className="text-right tabular" />
          </FormField>
          {needsNote && (
            <FormField label="Why is there a difference?" required>
              <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. change given short" />
            </FormField>
          )}
          <Button type="submit" shape="pill" className="w-full" disabled={!ready} loading={close.isPending}>
            <Lock aria-hidden />
            Close Day
          </Button>
        </form>
      )}
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        icon={Lock}
        title={`Close ${formatDate(day.date)}?`}
        description="A closed day is locked: no more counter payments are dated today, and today's cash receipts can't be voided."
        confirmLabel="Close and lock"
        loading={close.isPending}
        onConfirm={() =>
          counted !== null &&
          close.mutate(
            { counted, note, expected: day.expected },
            {
              onSuccess: () => {
                setConfirming(false);
                toast.success("Day closed and locked.");
                onClosed?.();
              },
              onError: () => setConfirming(false),
            },
          )
        }
      >
        <p className="text-sm text-fg">
          Expected {formatMoney(day.expected)} · counted {counted === null ? "—" : formatMoney(counted)}
        </p>
      </ConfirmDialog>
    </div>
  );
}

/** Today's cash: expected against counted; closing locks the day. */
export function CashClosingPanel({ onClosed }: { onClosed?: () => void }) {
  const query = useCashDay();
  return (
    <AsyncContent query={query} compact skeleton={<Skeleton className="h-52 w-full rounded-tile" />} empty={{ title: "No cash day", icon: Wallet }}>
      {(day) => <ClosingForm day={day} onClosed={onClosed} />}
    </AsyncContent>
  );
}
