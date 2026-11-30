import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Check, CreditCard, FileText, Phone, Printer, ReceiptText, Send, Tag, UserRound, Users, XCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import { FindStudentCard } from "@/components/finance/collect/FindStudent";
import { FinancePage } from "@/components/finance/FinancePage";
import { AmountRow, AutoChip, Money, ReasonDialog, RollingMoney } from "@/components/finance/FinanceBits";
import { financePaths, METHOD_IDS } from "@/components/finance/meta";
import { ReceiptDocument, ReceiptPrintSheet } from "@/components/finance/ReceiptSheet";
import { SuccessCheck } from "@/components/motion";
import { PersonAvatar } from "@/components/ui/avatar";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState } from "@/components/ui/EmptyState";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { Stepper } from "@/components/ui/Stepper";
import { Switch } from "@/components/ui/switch";
import { TemplatePicker } from "@/components/ui/TemplatePicker";
import { useConfirmPayment, useFeeSheet, useFinanceReference, useFinanceRole, usePaymentsStats, useSendReceipt, useWaiveLateFee } from "@/hooks/finance/useFinance";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { usePrintDocument } from "@/hooks/finance/usePrintDocument";
import { useUrlState } from "@/hooks/useUrlState";
import { formatDayMonth, monthLabel } from "@/lib/finance/calendar";
import { moneyInput, parseMoney, sumMoney } from "@/lib/finance/money";
import { formatMoney, currencySymbol } from "@/lib/format";
import { PAYMENT_METHOD } from "@/lib/finance/paymentMethods";
import { lateFeeText } from "@/lib/finance/lateFees";
import { fadeUp, panelSwap } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { FeeSheet, FinanceSettings, OpenLine, PaymentMethodId, Receipt } from "@/types/finance";
import { useSensitiveView } from "@/hooks/audit/useSensitiveView";

const STEPS = [
  { id: "student", label: "Student" },
  { id: "items", label: "Items" },
  { id: "payment", label: "Payment" },
];

const newKey = () => `pay-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** What is ticked on the counter. Everything owed starts ticked. */
function useSelection(sheet: FeeSheet | null | undefined) {
  const [lines, setLines] = useState<Set<string>>(new Set());
  const [fees, setFees] = useState<Set<string>>(new Set());
  // Re-tick everything when the list of dues changes (another student, a payment, a waiver).
  const signature = sheet ? `${sheet.student.id}|${sheet.lines.map((l) => `${l.lineId}:${l.open}`).join(",")}|${sheet.lateFees.map((f) => f.lineId).join(",")}|${sheet.pendingWaivers.join(",")}` : "";
  const latest = useRef(sheet);
  latest.current = sheet;
  useEffect(() => {
    const s = latest.current;
    setLines(new Set(s?.lines.map((l) => l.lineId) ?? []));
    setFees(new Set(s?.lateFees.filter((f) => !s.pendingWaivers.includes(f.lineId)).map((f) => f.lineId) ?? []));
  }, [signature]);

  const toggle = (set: typeof setLines, id: string, on: boolean) =>
    set((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const chosen = sheet?.lines.filter((l) => lines.has(l.lineId)) ?? [];
  const chosenFees = sheet?.lateFees.filter((f) => fees.has(f.lineId)) ?? [];
  // A line with nothing paid yet shows its price and discount separately.
  const gross = (l: OpenLine) => (l.open === l.gross - l.concession ? l.gross : l.open);
  const concession = sumMoney(chosen.map((l) => gross(l) - l.open));
  const subtotal = sumMoney(chosen.map(gross)) + sumMoney(chosenFees.map((f) => f.fee));
  return {
    lines,
    fees,
    chosen,
    chosenFees,
    subtotal,
    concession,
    payable: subtotal - concession,
    toggleLine: (id: string, on: boolean) => toggle(setLines, id, on),
    toggleFee: (id: string, on: boolean) => toggle(setFees, id, on),
  };
}

type Selection = ReturnType<typeof useSelection>;

function DetailsCard({ sheet, selection, onWaive, lateRule, today }: { sheet: FeeSheet; selection: Selection; onWaive: (lineId: string) => void; lateRule: string; today: string }) {
  const { student } = sheet;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4">
        <PersonAvatar name={student.name} src={student.photoUrl ?? undefined} size="2xl" />
        <div className="min-w-0 flex-1">
          <h4 className="text-xl font-semibold text-fg">{student.name}</h4>
          <StatusChip tone="brand" className="mt-1">
            Class {student.label}
          </StatusChip>
          <p className="mt-1.5 flex items-center gap-1.5 text-body text-fg">
            <UserRound className="h-3.5 w-3.5 text-fg-muted" aria-hidden />
            {student.guardianRelation}: {student.guardianName}
          </p>
          <a href={`tel:${student.guardianPhone.replace(/[^+\d]/g, "")}`} className="flex items-center gap-1.5 text-body text-fg hover:text-primary">
            <Phone className="h-3.5 w-3.5 text-fg-muted" aria-hidden />
            {student.guardianPhone}
          </a>
        </div>
        {sheet.concessionLabel && (
          <StatusChip tone="brand" size="md">
            <Tag className="h-3.5 w-3.5" aria-hidden />
            {sheet.concessionLabel}
          </StatusChip>
        )}
      </div>

      {sheet.lines.length === 0 && sheet.lateFees.length === 0 ? (
        <EmptyState compact icon={Check} title="Nothing is due" description={sheet.advance ? `${formatMoney(sheet.advance)} is held as an advance.` : "An amount paid now is kept as an advance."} />
      ) : (
        <div className="overflow-x-auto rounded-tile border border-border">
          <table className="w-full text-body">
            <caption className="sr-only">Unpaid fees of {student.name}</caption>
            <thead className="bg-surface-muted text-left text-xs text-fg-muted">
              <tr>
                <th scope="col" className="px-3 py-2">Select</th>
                <th scope="col" className="px-2 py-2">Item</th>
                <th scope="col" className="px-2 py-2">Month</th>
                <th scope="col" className="px-2 py-2 text-right">Amount</th>
                <th scope="col" className="px-3 py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {sheet.lines.map((l) => {
                const late = l.dueDate < today;
                const price = l.open === l.gross - l.concession ? l.gross : l.open;
                return (
                  <tr key={l.lineId} className="border-t border-border">
                    <td className="px-3 py-2.5">
                      <Checkbox checked={selection.lines.has(l.lineId)} onCheckedChange={(v) => selection.toggleLine(l.lineId, v === true)} aria-label={`Pay ${l.label} for ${monthLabel(l.month)}`} />
                    </td>
                    <td className="px-2 py-2.5 font-medium text-fg">{l.label.replace(/ Fee$/, "")}</td>
                    <td className="px-2 py-2.5 text-fg">{monthLabel(l.month, "bs").replace(/ \d+$/, "")}</td>
                    <td className="px-2 py-2.5 text-right">
                      <Money amount={price} className="text-fg" />
                      {price !== l.open && <span className="block text-xs text-success">{formatMoney(l.open - price)}</span>}
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusChip tone={late ? "fin-overdue" : "fin-due"}>{late ? "Overdue" : "Due"}</StatusChip>
                      <span className="block pt-0.5 text-2xs text-fg-muted">{formatDayMonth(l.dueDate)}</span>
                    </td>
                  </tr>
                );
              })}
              {sheet.lateFees.map((f) => {
                const waiting = sheet.pendingWaivers.includes(f.lineId);
                const source = sheet.lines.find((l) => l.lineId === f.lineId);
                return (
                  <tr key={`late-${f.lineId}`} className="border-t border-border">
                    <td className="px-3 py-2.5">
                      <Checkbox checked={selection.fees.has(f.lineId)} disabled={waiting} onCheckedChange={(v) => selection.toggleFee(f.lineId, v === true)} aria-label={`Charge late fee on ${source?.label ?? "dues"}`} />
                    </td>
                    <td className="px-2 py-2.5 font-medium text-fg">
                      Late fee
                      <span className="block text-2xs font-normal text-fg-muted">{f.days} days late</span>
                    </td>
                    <td className="px-2 py-2.5 text-fg-muted">—</td>
                    <td className="px-2 py-2.5 text-right">
                      <Money amount={f.fee} className="text-fg" />
                    </td>
                    <td className="px-3 py-2.5">
                      {waiting ? (
                        <StatusChip tone="fin-pending">Waiver pending</StatusChip>
                      ) : (
                        <Button variant="soft" size="xs" shape="pill" onClick={() => onWaive(f.lineId)}>
                          Waive
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {sheet.lateFees.length > 0 && <AutoChip rule={lateRule} className="justify-end border-t border-border px-3 py-2" />}
        </div>
      )}

      <div className="space-y-1.5 rounded-tile border border-border p-3">
        <AmountRow label="Subtotal" amount={formatMoney(selection.subtotal)} />
        <AmountRow label="Concession" amount={formatMoney(-selection.concession)} tone="success" />
        <div className="flex items-baseline justify-between gap-3 rounded-control bg-surface-muted px-3 py-2.5">
          <span className="text-base font-semibold text-fg">Total Payable</span>
          <RollingMoney amount={selection.payable} className="text-3xl font-semibold text-fg" />
        </div>
      </div>
    </div>
  );
}

function PaymentForm({ sheet, selection, settings, onPaid }: { sheet: FeeSheet; selection: Selection; settings: FinanceSettings; onPaid: (receipt: Receipt, sent: boolean) => void }) {
  const confirm = useConfirmPayment();
  const methods = METHOD_IDS.filter((m) => settings.paymentMethods[m]);
  const [mode, setMode] = useState<"full" | "partial">("full");
  const [partialText, setPartialText] = useState("");
  const [method, setMethod] = useState<PaymentMethodId>(methods[0] ?? "cash");
  const [receivedText, setReceivedText] = useState("");
  const [reference, setReference] = useState("");
  const [remarks, setRemarks] = useState("");
  const [send, setSend] = useState(settings.general.autoSendReceipt);
  const [attempted, setAttempted] = useState(false);
  // One key per attempt: pressing Confirm twice can only make one receipt.
  const key = useRef(newKey());
  const busy = useRef(false);

  const amount = mode === "full" ? selection.payable : parseMoney(partialText);
  const received = method === "cash" && receivedText.trim() ? parseMoney(receivedText) : null;
  const nothingChosen = !selection.chosen.length && !selection.chosenFees.length;
  const errors = {
    amount:
      amount === null || amount <= 0
        ? mode === "full"
          ? "Tick at least one item."
          : "Enter an amount greater than zero."
        : mode === "partial" && amount > selection.payable
          ? `At most ${formatMoney(selection.payable)}.`
          : nothingChosen
            ? "Tick at least one item."
            : undefined,
    reference: method !== "cash" && !reference.trim() ? "Enter the transaction reference." : undefined,
    received: method === "cash" && receivedText.trim() && (received === null || (amount !== null && received < amount)) ? "Cash received is less than the amount." : undefined,
  };
  const invalid = Boolean(errors.amount || errors.reference || errors.received);

  const submit = () => {
    setAttempted(true);
    if (invalid || amount === null || busy.current || sheet.cashClosed) return;
    busy.current = true;
    confirm.mutate(
      {
        studentId: sheet.student.id,
        lineIds: selection.chosen.map((l) => l.lineId),
        lateFeeLineIds: selection.chosenFees.map((f) => f.lineId),
        amount,
        method,
        reference,
        received,
        remarks,
        sendReceipt: send,
        idempotencyKey: key.current,
      },
      {
        onSuccess: (r) => onPaid(r.receipt, send),
        onSettled: () => {
          busy.current = false;
        },
      },
    );
  };

  return (
    <form
      noValidate
      className="space-y-3.5"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="rounded-tile bg-primary-soft px-4 py-3">
        {mode === "full" ? (
          <p className="text-3xl font-semibold tabular text-fg">
            <span className="mr-2 text-fg-muted">Rs</span>
            {formatMoney(selection.payable, { symbol: false })}
          </p>
        ) : (
          <FormField label={`Amount to pay now (${currencySymbol()})`} error={attempted || partialText ? errors.amount : undefined}>
            <div className="flex items-center gap-2">
              <Input inputMode="decimal" inputSize="lg" autoFocus value={partialText} onChange={(e) => setPartialText(e.target.value)} placeholder={moneyInput(selection.payable)} className="text-right text-xl font-semibold tabular" />
              {partialText && (
                <Button type="button" variant="ghost" size="icon" aria-label="Clear amount" onClick={() => setPartialText("")}>
                  <XCircle aria-hidden />
                </Button>
              )}
            </div>
          </FormField>
        )}
        {mode === "partial" && <p className="mt-1 text-xs text-fg-muted">The oldest dues are paid first.</p>}
      </div>
      <SegmentedControl semantics="radio" variant="pills" stretch ariaLabel="Full or partial payment" value={mode} onChange={setMode} options={[{ value: "full", label: "Pay full" }, { value: "partial", label: "Pay partial" }]} />

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-fg">Payment Method</legend>
        <TemplatePicker
          label="Payment method"
          optionLabel={(label) => label}
          value={method}
          onChange={(m) => {
            setMethod(m);
            setReference("");
          }}
          options={methods.map((id) => ({ id, label: PAYMENT_METHOD[id].label }))}
          className="grid grid-cols-3 gap-2 [&>div]:items-stretch [&_button]:w-full"
          renderThumb={(id) => {
            const m = PAYMENT_METHOD[id];
            return (
              <span className="flex h-14 flex-col items-center justify-center gap-1 text-xs font-medium text-fg">
                <span className="flex items-center gap-1.5">
                  <span aria-hidden className={cn("h-2 w-2 rounded-pill", m.dot)} />
                  <m.icon className="h-4 w-4 text-fg-muted" aria-hidden />
                </span>
                {m.label}
              </span>
            );
          }}
        />
      </fieldset>

      {method === "cash" ? (
        <>
          <FormField label={`Cash received (${currencySymbol()})`} error={errors.received}>
            <Input inputMode="decimal" value={receivedText} onChange={(e) => setReceivedText(e.target.value)} placeholder={amount ? moneyInput(amount) : "0"} className="text-right tabular" />
          </FormField>
          {received !== null && amount !== null && received >= amount && (
            <p className="flex items-center gap-2 rounded-control bg-success-soft px-3 py-2 text-body font-medium text-success" aria-live="polite">
              <Check className="h-4 w-4" aria-hidden />
              Received {formatMoney(received)} · Change {formatMoney(received - amount)}
            </p>
          )}
        </>
      ) : (
        <FormField label="Transaction reference" required error={attempted ? errors.reference : undefined}>
          <Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="From the app or bank slip" />
        </FormField>
      )}
      <FormField label="Remarks (Optional)">
        <Input value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Add remarks…" />
      </FormField>
      <label className="flex items-center gap-2 text-body text-fg">
        <Send className="h-4 w-4 text-fg-muted" aria-hidden />
        <span className="flex-1">Send receipt to parent (SMS + App)</span>
        <Switch checked={send} onCheckedChange={setSend} aria-label="Send receipt to parent by SMS and app" />
      </label>

      {sheet.cashClosed && (
        <Callout tone="warning" title="Today is closed">
          The counter reopens tomorrow.
        </Callout>
      )}
      <p role="alert" className="text-body text-danger empty:hidden">
        {attempted && errors.amount && mode === "full" ? errors.amount : confirm.isError ? confirm.error.message : ""}
      </p>
      <Button type="submit" size="xl" shape="pill" className="w-full" loading={confirm.isPending} disabled={sheet.cashClosed || confirm.isPending || nothingChosen}>
        {!confirm.isPending && <Check aria-hidden />}
        {confirm.isPending ? "Processing…" : `Confirm Payment · ${formatMoney(amount ?? 0)}`}
      </Button>
      {confirm.isPending && <ProgressBar value={70} striped label="Processing the payment" />}
      {/* The receipt that will be written. */}
      <div aria-hidden className="flex items-center justify-between rounded-tile border border-dashed border-border px-3 py-2.5">
        <span className="flex items-center gap-2 text-xs font-medium text-fg">
          <ReceiptText className="h-5 w-5 text-primary" />
          Fee Receipt
        </span>
        <span className="text-right text-2xs text-fg-muted">
          Next receipt no.
          <span className="block rounded-pill bg-surface-muted px-2 py-0.5 text-xs font-medium text-fg tabular">{sheet.nextReceiptNo}</span>
        </span>
      </div>
    </form>
  );
}

function PaidPanel({ receipt, sent, onNew }: { receipt: Receipt; sent: boolean; onNew: () => void }) {
  const printDocument = usePrintDocument();
  const send = useSendReceipt();
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus({ preventScroll: true }), []);
  return (
    <div className="space-y-4">
      <div className="flex flex-col items-center gap-2 text-center" role="status">
        <SuccessCheck />
        <p className="text-lg font-semibold text-fg">Payment received</p>
        <p className="text-sm text-fg-muted">
          {formatMoney(receipt.amount)} · <span className="font-medium text-fg tabular">{receipt.number}</span>
          {sent && <span className="block">Receipt sent to the parent by SMS and app.</span>}
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button ref={first} shape="pill" onClick={onNew}>
          New payment
        </Button>
        <Button variant="outline-primary" shape="pill" onClick={() => printDocument(<ReceiptPrintSheet receipt={receipt} />)}>
          <Printer aria-hidden />
          Print
        </Button>
        <Button
          variant="outline"
          shape="pill"
          loading={send.isPending}
          onClick={() => send.mutate(receipt.id, { onSuccess: (r) => toast.success(`${receipt.number} sent to ${r.to}.`) })}
        >
          <Send aria-hidden />
          {sent ? "Send again" : "Send"}
        </Button>
      </div>
      <motion.div variants={fadeUp} initial="hidden" animate="show" transition={{ delay: 0.15 }} className="rounded-tile border border-border p-4">
        <ReceiptDocument receipt={receipt} status={receipt.partial ? "partial" : "paid"} />
      </motion.div>
      <Button asChild variant="link" className="w-full">
        <Link to={financePaths.payments("receipts", receipt.id)}>Open in Payments</Link>
      </Button>
    </div>
  );
}

/** Finance › Collect Fee: find the student, tick what is paid, issue the receipt. */
export function CollectFeePage() {
  const [url, setUrl] = useUrlState({ student: "" });
  const reference = useFinanceReference();
  const { user } = useFinanceRole();
  const stats = usePaymentsStats();
  const sheet = useFeeSheet(url.student);
  const current = sheet.data && sheet.data.student.id === url.student ? sheet.data : null;
  useSensitiveView(current ? { key: `finance:student:${current.student.id}`, module: "fees", what: `Viewed the fees of ${current.student.name}`, record: { module: "fees", type: "student fees", id: current.student.id, label: current.student.name, route: `/finance/collect?student=${current.student.id}` } } : null);
  const selection = useSelection(current);
  const [paid, setPaid] = useState<{ receipt: Receipt; sent: boolean } | null>(null);
  const [round, setRound] = useState(0);
  const [waiving, setWaiving] = useState<string | null>(null);
  const waive = useWaiveLateFee();
  // "print" keeps the desktop layout (and the receipt sheet inside it) mounted while printing.
  const wide = useMediaQuery("print, (min-width: 1024px)");
  const [step, setStep] = useState(url.student ? 1 : 0);
  const settings = reference.data?.settings;
  const lateRule = useMemo(() => (settings ? lateFeeText(settings.lateFee) : ""), [settings]);

  const select = (id: string) => {
    setPaid(null);
    setUrl({ student: id });
    setRound((r) => r + 1);
    setStep(1);
  };
  const restart = () => {
    setPaid(null);
    setUrl({ student: "" });
    setRound((r) => r + 1);
    setStep(0);
  };
  const show = (index: number) => wide || step === index;
  const waivingFee = current?.lateFees.find((f) => f.lineId === waiving);

  return (
    <FinancePage
      crumbs={[{ label: "Collect Fee" }]}
      title="Collect Fee"
      description="Search a student, choose what to pay, and issue a receipt in seconds."
      actions={
        <>
          <StatusChip tone="neutral" appearance="outline" size="md" className="h-11 px-5 text-sm text-fg">
            <UserRound className="h-4 w-4" aria-hidden />
            {settings?.general.counterName ?? "Counter"} · Cashier: {user.name}
          </StatusChip>
          <Button asChild shape="pill" size="lg">
            <Link to={`/finance/payments?from=${reference.data?.today ?? ""}&to=${reference.data?.today ?? ""}`}>
              <FileText aria-hidden />
              Today's Receipts{stats.data ? ` (${stats.data.todayReceipts})` : ""}
            </Link>
          </Button>
        </>
      }
    >
      {!wide && <Stepper steps={STEPS} current={step} onStepClick={setStep} reachable={(i) => i === 0 || Boolean(url.student)} />}

      <div className="grid items-start gap-grid lg:grid-cols-2 xl:grid-cols-counter">
        {show(0) && (
          <div className="min-w-0 lg:row-span-2 xl:row-span-1">
            <FindStudentCard selected={url.student} onSelect={select} autoFocus={!url.student} />
          </div>
        )}
        {show(1) && (
          <Card title="Fee Details" icon={FileText} className="min-w-0">
            {!url.student ? (
              <EmptyState icon={Users} title="Choose a student" description="Their unpaid fees appear here." />
            ) : (
              <AsyncContent query={sheet} skeleton={<Skeleton className="h-96 w-full rounded-tile" />} empty={{ title: "Student not found", icon: Users }}>
                {() =>
                  current && settings ? (
                    <motion.div key={current.student.id} variants={panelSwap} initial="hidden" animate="show">
                      <DetailsCard sheet={current} selection={selection} onWaive={setWaiving} lateRule={lateRule} today={reference.data?.today ?? ""} />
                    </motion.div>
                  ) : (
                    <Skeleton className="h-96 w-full rounded-tile" />
                  )
                }
              </AsyncContent>
            )}
            {!wide && current && (
              <div className="mt-3 flex gap-2">
                <Button variant="outline" shape="pill" onClick={() => setStep(0)}>
                  <ArrowLeft aria-hidden />
                  Student
                </Button>
                <Button shape="pill" className="flex-1" onClick={() => setStep(2)}>
                  Continue to payment
                </Button>
              </div>
            )}
          </Card>
        )}
        {show(2) && (
          <Card title="Payment" icon={CreditCard} className="min-w-0">
            <AnimatePresence mode="wait" initial={false}>
              {paid ? (
                <motion.div key="paid" variants={panelSwap} initial="hidden" animate="show" exit="exit">
                  <PaidPanel receipt={paid.receipt} sent={paid.sent} onNew={restart} />
                </motion.div>
              ) : current && settings ? (
                <motion.div key={`form-${current.student.id}-${round}`} variants={panelSwap} initial="hidden" animate="show" exit="exit">
                  <PaymentForm sheet={current} selection={selection} settings={settings} onPaid={(receipt, sent) => setPaid({ receipt, sent })} />
                </motion.div>
              ) : (
                <motion.div key="empty" variants={panelSwap} initial="hidden" animate="show" exit="exit">
                  <EmptyState icon={CreditCard} title="No student chosen" description="Payment options appear once a student is selected." />
                </motion.div>
              )}
            </AnimatePresence>
            {!wide && !paid && (
              <Button variant="ghost" shape="pill" className="mt-2" onClick={() => setStep(1)}>
                <ArrowLeft aria-hidden />
                Back to items
              </Button>
            )}
          </Card>
        )}
      </div>

      <ReasonDialog
        open={Boolean(waiving)}
        onOpenChange={(o) => !o && setWaiving(null)}
        title={`Waive late fee ${waivingFee ? formatMoney(waivingFee.fee) : ""}`}
        description="Waivers are logged. Above the discount limit they wait for approval."
        confirmLabel="Waive"
        loading={waive.isPending}
        suggestions={["Paid on a holiday", "Family emergency", "Billing mistake"]}
        onConfirm={(reason) =>
          waiving &&
          waive.mutate(
            { studentId: url.student, lineId: waiving, reason },
            {
              onSuccess: (r) => {
                toast.success(r.status === "pending" ? "Waiver sent for approval." : "Late fee waived.");
                setWaiving(null);
              },
            },
          )
        }
      />
    </FinancePage>
  );
}
