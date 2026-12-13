/**
 * The school pays SchoolOS: choose invoices → method → the gateway step
 * (redirect simulation, QR with a countdown, or bank details + slip) →
 * result (receipt / waiting for verification / failed + retry).
 */
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, Building2, Clock, CreditCard, ExternalLink, Landmark, Lock, QrCode, RotateCcw, Smartphone, Wallet, XCircle, type LucideIcon } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";

import { SuccessCheck } from "@/components/motion/SuccessCheck";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DateInput } from "@/components/ui/DateInput";
import { Drawer } from "@/components/ui/drawer";
import { FileDropzone, FileRow } from "@/components/ui/FileDropzone";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { StatusChip } from "@/components/ui/StatusChip";
import { AmountRow, Fact, Money } from "@/components/platform/billing/BillingBits";
import { newIdempotencyKey } from "@/components/platform/billing/ledgerMeta";
import { useSchoolBillingActions } from "@/hooks/useBillingLedger";
import { oldestFirst } from "@/lib/billing/allocation";
import { moneyInput, parseMoney } from "@/lib/finance/money";
import { formatDate, formatMoney } from "@/lib/format";
import { stepSlide } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { GATEWAYS, type CreatedPayment, type GatewayId } from "@/services/payments";
import { today } from "@/services/platform/billingService";
import type { SchoolBilling } from "@/services/platform/billingLedger";
import type { Payment } from "@/types/billing";

type Method = GatewayId | "bank-transfer";
type Step = "choose" | "method" | "gateway" | "result";

const TILES: { id: Method; label: string; hint: string; icon: LucideIcon }[] = [
  { id: "esewa", label: "eSewa", hint: "Wallet", icon: Wallet },
  { id: "khalti", label: "Khalti", hint: "Wallet", icon: Smartphone },
  { id: "fonepay", label: "Fonepay", hint: "Scan a QR", icon: QrCode },
  { id: "connectips", label: "ConnectIPS", hint: "From your bank", icon: Building2 },
  { id: "bank-transfer", label: "Bank transfer", hint: "Upload the slip", icon: Landmark },
  { id: "card", label: "Card", hint: "Coming soon", icon: CreditCard },
];
const ORDER: Step[] = ["choose", "method", "gateway", "result"];

export function PayDrawer({ open, onOpenChange, billing, preselect }: { open: boolean; onOpenChange: (open: boolean) => void; billing: SchoolBilling; preselect?: string[] }) {
  const a = useSchoolBillingActions();
  const reduce = useReducedMotion();
  const key = useRef(newIdempotencyKey());
  const openInvoices = oldestFirst(billing.invoices.filter((i) => i.balance > 0 && i.status !== "void"));
  const [step, setStep] = useState<Step>("choose");
  const [dir, setDir] = useState(1);
  const [chosen, setChosen] = useState<string[]>([]);
  const [method, setMethod] = useState<Method | null>(null);
  const [created, setCreated] = useState<CreatedPayment | null>(null);
  const [payment, setPayment] = useState<Payment | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [slip, setSlip] = useState({ amount: "", date: today(), reference: "", bank: "" });
  const [file, setFile] = useState<File | null>(null);

  useEffect(() => {
    if (!open) return;
    const pre = (preselect ?? []).filter((id) => openInvoices.some((i) => i.id === id));
    setChosen(pre.length ? pre : openInvoices.map((i) => i.id));
    setStep("choose");
    setMethod(null);
    setCreated(null);
    setPayment(null);
    setFile(null);
    key.current = newIdempotencyKey();
    // Opening the drawer starts a fresh payment; the open invoices are read once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const total = openInvoices.filter((i) => chosen.includes(i.id)).reduce((n, i) => n + i.balance, 0);
  const go = (next: Step) => {
    setDir(ORDER.indexOf(next) >= ORDER.indexOf(step) ? 1 : -1);
    setStep(next);
  };

  // QR countdown.
  useEffect(() => {
    if (step !== "gateway" || !created?.expiresIn) return;
    setSeconds(created.expiresIn);
    const t = window.setInterval(() => setSeconds((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(t);
  }, [step, created]);

  const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : "Something went wrong.");

  const start = () => {
    if (!method) return;
    if (method === "bank-transfer") {
      setSlip({ amount: moneyInput(total), date: today(), reference: "", bank: billing.bank.bank });
      return go("gateway");
    }
    a.startGateway.mutate(
      { invoiceIds: chosen, method, idempotencyKey: key.current },
      {
        onSuccess: (r) => {
          setCreated(r.created);
          setPayment(r.payment);
          go("gateway");
        },
        onError: fail,
      },
    );
  };

  const confirm = () => {
    if (!payment) return;
    a.confirmGateway.mutate(payment.id, {
      onSuccess: (p) => {
        setPayment(p);
        go("result");
      },
      onError: fail,
    });
  };

  const sendSlip = () => {
    const amount = parseMoney(slip.amount);
    if (!amount || !file) return toast.error(!file ? "Add a photo of the bank slip." : "Enter the amount you deposited.");
    a.submitBankSlip.mutate(
      { invoiceIds: chosen, amount, bank: slip.bank, date: slip.date, reference: slip.reference, proofFile: file.name, idempotencyKey: key.current },
      {
        onSuccess: (p) => {
          setPayment(p);
          go("result");
        },
        onError: fail,
      },
    );
  };

  const retry = () => {
    key.current = newIdempotencyKey();
    setCreated(null);
    setPayment(null);
    go("method");
  };

  const gateway = method && method !== "bank-transfer" ? GATEWAYS[method] : null;
  const expired = !!created?.expiresIn && seconds === 0;

  const footer =
    step === "choose" ? (
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-fg-muted">
          To pay <Money amount={total} className="ml-1 text-base font-semibold text-fg" />
        </p>
        <Button shape="pill" disabled={!total} onClick={() => go("method")}>
          Continue
          <ArrowRight aria-hidden />
        </Button>
      </div>
    ) : step === "method" ? (
      <div className="flex justify-between gap-2">
        <Button variant="ghost" shape="pill" onClick={() => go("choose")}>
          <ArrowLeft aria-hidden />
          Back
        </Button>
        <Button shape="pill" disabled={!method} loading={a.startGateway.isPending} onClick={start}>
          {method === "bank-transfer" ? "Continue" : `Pay ${formatMoney(total)}`}
          <ArrowRight aria-hidden />
        </Button>
      </div>
    ) : step === "gateway" && method === "bank-transfer" ? (
      <div className="flex justify-between gap-2">
        <Button variant="ghost" shape="pill" onClick={() => go("method")}>
          <ArrowLeft aria-hidden />
          Back
        </Button>
        <Button shape="pill" loading={a.submitBankSlip.isPending} onClick={sendSlip}>
          Send for verification
        </Button>
      </div>
    ) : step === "result" ? (
      <div className="flex justify-end gap-2">
        {payment?.status === "failed" ? (
          <Button shape="pill" onClick={retry}>
            <RotateCcw aria-hidden />
            Try again
          </Button>
        ) : payment?.status === "pending" ? (
          <Button shape="pill" loading={a.confirmGateway.isPending} onClick={confirm}>
            Check again
          </Button>
        ) : (
          <Button shape="pill" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        )}
      </div>
    ) : undefined;

  return (
    <Drawer open={open} onOpenChange={onOpenChange} title="Pay SchoolOS" description="Your subscription invoices. Receipts come by email." widthClassName="sm:max-w-lg" footer={footer}>
      <div className="relative overflow-hidden p-5">
        <AnimatePresence mode="wait" custom={dir} initial={false}>
          <motion.div key={step} custom={dir} variants={reduce ? undefined : stepSlide} initial="enter" animate="center" exit="exit" className="space-y-5">
            {step === "choose" &&
              (openInvoices.length ? (
                <fieldset className="space-y-1.5">
                  <legend className="mb-2 text-sm font-medium text-fg">Invoices to pay</legend>
                  {openInvoices.map((i) => (
                    <label key={i.id} className="flex cursor-pointer items-center gap-3 rounded-tile border border-border px-3 py-2.5 hover:bg-surface-muted">
                      <Checkbox checked={chosen.includes(i.id)} onCheckedChange={(v) => setChosen((c) => (v === true ? [...c, i.id] : c.filter((x) => x !== i.id)))} />
                      <span className="min-w-0 flex-1">
                        <span className="block font-mono text-sm text-fg">{i.number}</span>
                        <span className={cn("text-xs", i.status === "overdue" ? "font-medium text-danger" : "text-fg-muted")}>
                          {i.status === "overdue" ? "Overdue · " : ""}Due {formatDate(i.dueDate)}
                        </span>
                      </span>
                      <Money amount={i.balance} className="text-sm text-fg" />
                    </label>
                  ))}
                </fieldset>
              ) : (
                <p className="text-sm text-fg-muted">Nothing to pay right now.</p>
              ))}

            {step === "method" && (
              <div role="radiogroup" aria-label="How to pay" className="grid grid-cols-2 gap-2">
                {TILES.map((t) => {
                  const disabled = t.id === "card";
                  const on = method === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      disabled={disabled}
                      onClick={() => setMethod(t.id)}
                      className={cn(
                        "flex items-center gap-3 rounded-tile border px-3 py-3 text-left transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                        on ? "border-primary bg-primary-soft/50" : "border-border hover:bg-surface-muted",
                        disabled && "cursor-not-allowed opacity-50 hover:bg-transparent",
                      )}
                    >
                      <t.icon className={cn("h-5 w-5 shrink-0", on ? "text-primary" : "text-fg-muted")} aria-hidden />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-fg">{t.label}</span>
                        <span className="block text-xs text-fg-muted">{t.hint}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {step === "gateway" && gateway && created && (
              <div className="space-y-4">
                <div className="rounded-tile border border-border">
                  <div className="flex items-center justify-between gap-2 border-b border-border bg-surface-muted px-4 py-2 text-xs text-fg-muted">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <Lock className="h-3 w-3 shrink-0" aria-hidden />
                      <span className="truncate">{created.redirectUrl ?? created.qrPayload}</span>
                    </span>
                    <StatusChip tone="warning" size="sm">
                      Test
                    </StatusChip>
                  </div>
                  <div className="space-y-4 p-5 text-center">
                    <p className="text-sm text-fg-muted">
                      {gateway.label} · pay <span className="font-medium text-fg">SchoolOS Pvt. Ltd.</span>
                    </p>
                    <p className="text-3xl font-semibold tabular text-fg">{formatMoney(payment?.amount ?? total)}</p>
                    {gateway.kind === "qr" ? (
                      <div className="flex flex-col items-center gap-2">
                        <div className={cn("rounded-tile bg-white p-3", expired && "opacity-30")}>
                          <QRCodeSVG value={created.qrPayload ?? ""} size={168} level="M" aria-label={`${gateway.label} QR code`} />
                        </div>
                        <p className={cn("flex items-center gap-1 text-sm tabular", seconds <= 20 ? "text-danger" : "text-fg-muted")} aria-live="polite">
                          <Clock className="h-3.5 w-3.5" aria-hidden />
                          {expired ? "This code has expired." : `Expires in ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`}
                        </p>
                        <p className="text-xs text-fg-muted">Scan with any banking app that supports Fonepay.</p>
                      </div>
                    ) : (
                      <p className="flex items-center justify-center gap-1.5 text-xs text-fg-muted">
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                        You'd sign in at {gateway.label} here. In test mode, the dev panel picks the outcome.
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex justify-between gap-2">
                  <Button variant="ghost" shape="pill" onClick={retry}>
                    Cancel
                  </Button>
                  <Button shape="pill" loading={a.confirmGateway.isPending} disabled={expired} onClick={confirm}>
                    {gateway.kind === "qr" ? "I've paid" : `Confirm at ${gateway.label}`}
                  </Button>
                </div>
              </div>
            )}

            {step === "gateway" && method === "bank-transfer" && (
              <div className="space-y-4">
                <div className="rounded-tile bg-surface-muted p-4">
                  <p className="mb-3 text-sm font-medium text-fg">Deposit or transfer to</p>
                  <dl className="grid grid-cols-2 gap-3">
                    <Fact label="Bank">{billing.bank.bank}</Fact>
                    <Fact label="Account name">{billing.bank.name}</Fact>
                    <Fact label="Account number">
                      <span className="font-mono">{billing.bank.number}</span>
                    </Fact>
                    <Fact label="Branch">{billing.bank.branch}</Fact>
                  </dl>
                  <p className="mt-3 text-xs text-fg-muted">Use the invoice number as the remark. We check slips within one working day.</p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField label="Amount deposited" required>
                    <Input inputMode="decimal" className="tabular" value={slip.amount} onChange={(e) => setSlip((s) => ({ ...s, amount: e.target.value }))} />
                  </FormField>
                  <FormField label="Deposit date" required>
                    <DateInput value={slip.date} max={today()} onChange={(e) => setSlip((s) => ({ ...s, date: e.target.value }))} />
                  </FormField>
                  <FormField label="Reference" required hint="On the slip or transfer receipt.">
                    <Input value={slip.reference} onChange={(e) => setSlip((s) => ({ ...s, reference: e.target.value }))} />
                  </FormField>
                  <FormField label="Paid from bank">
                    <Input value={slip.bank} onChange={(e) => setSlip((s) => ({ ...s, bank: e.target.value }))} />
                  </FormField>
                </div>
                <FormField label="Bank slip" required>
                  {file ? (
                    <FileRow name={file.name} size={file.size} onRemove={() => setFile(null)} />
                  ) : (
                    <FileDropzone compact accept=".jpg,.jpeg,.png,.pdf" maxBytes={5 * 1024 * 1024} onFiles={(f) => setFile(f[0] ?? null)} onError={(m) => toast.error(m)} hint="Photo or PDF · Max 5 MB" />
                  )}
                </FormField>
              </div>
            )}

            {step === "result" && payment && <Result payment={payment} />}
          </motion.div>
        </AnimatePresence>
      </div>
    </Drawer>
  );
}

function Result({ payment }: { payment: Payment }) {
  if (payment.status === "succeeded" || payment.status === "partially-refunded") {
    return (
      <div className="space-y-5">
        <div className="pt-2">
          <SuccessCheck label="Payment received" />
        </div>
        <div className="space-y-2 rounded-tile border border-border p-4">
          <p className="text-sm font-semibold text-fg">Receipt</p>
          <AmountRow label="Amount" amount={<Money amount={payment.amount} />} />
          <AmountRow label="Method" amount={payment.method === "bank-transfer" ? "Bank transfer" : GATEWAYS[payment.method as GatewayId]?.label ?? payment.method} />
          {payment.gatewayTxnId && <AmountRow label="Transaction" amount={<span className="font-mono text-xs">{payment.gatewayTxnId}</span>} />}
          {payment.unallocated > 0 && <AmountRow label="Kept as credit" amount={<Money amount={payment.unallocated} />} tone="success" />}
          <p className="pt-1 text-xs text-fg-muted">A copy has been sent to your email. Paid invoices are marked paid at once.</p>
        </div>
      </div>
    );
  }
  if (payment.status === "verifying" || payment.status === "pending") {
    return (
      <div className="space-y-3 py-4 text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-pill bg-warning-soft text-warning">
          <Clock className="h-7 w-7" aria-hidden />
        </span>
        <p className="text-title font-semibold text-fg">{payment.status === "verifying" ? "Waiting for verification" : "Waiting for the gateway"}</p>
        <p className="text-sm text-fg-muted">
          {payment.status === "verifying" ? "We'll check your slip within one working day and let you know. Your invoices stay open until then." : "The gateway hasn't confirmed yet. Check again in a minute; you won't be charged twice."}
        </p>
      </div>
    );
  }
  return (
    <div className="space-y-3 py-4 text-center">
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-pill bg-danger-soft text-danger">
        <XCircle className="h-7 w-7" aria-hidden />
      </span>
      <p className="text-title font-semibold text-fg">Payment didn't go through</p>
      <p className="text-sm text-fg-muted">{payment.failureReason ?? "Nothing was charged."} Try again, or choose another way to pay.</p>
    </div>
  );
}
