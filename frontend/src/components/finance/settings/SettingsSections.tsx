import { useState, type ReactNode } from "react";
import { CheckCircle2, FileText, History, Lock, ShieldCheck } from "lucide-react";

import { AuditLogTable } from "@/components/audit/AuditLogTable";
import { AutoChip } from "@/components/finance/FinanceBits";
import { AUDIT_ACTION, METHOD_IDS } from "@/components/finance/meta";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Callout } from "@/components/ui/Callout";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { TableSkeleton } from "@/components/ui/DataTable";
import { SearchField } from "@/components/ui/FilterBar";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { RuleToggleRow } from "@/components/ui/RuleToggleRow";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusChip } from "@/components/ui/StatusChip";
import { Switch } from "@/components/ui/switch";
import { useFinanceAudit } from "@/hooks/finance/useFinance";
import { ROLE_LABEL } from "@/lib/finance/approvals";
import { formatDate, monthLabel } from "@/lib/finance/calendar";
import { fiscalStartName } from "@/lib/settings/fiscal";
import { lateFeeText } from "@/lib/finance/lateFees";
import { moneyInput, parseMoney } from "@/lib/finance/money";
import { formatMoney, currencySymbol } from "@/lib/format";
import { PAYMENT_METHOD } from "@/lib/finance/paymentMethods";
import { formatNumber, formatProblem } from "@/lib/finance/receiptNumber";
import type { ApprovalRule, ApprovalRuleKind, AuditArea, FinanceSettings, ReminderChannel } from "@/types/finance";
import { Link } from "react-router-dom";

export interface SectionProps {
  draft: FinanceSettings;
  change: (patch: (s: FinanceSettings) => FinanceSettings) => void;
}

const whole = (text: string) => (text.trim() === "" ? NaN : Number(text));

function NumberField({ label, value, onChange, min, max, hint }: { label: string; value: number; onChange: (n: number) => void; min: number; max: number; hint?: ReactNode }) {
  const bad = !(value >= min && value <= max);
  return (
    <FormField label={label} hint={hint} error={bad ? `Between ${min} and ${max}.` : undefined}>
      <Input type="number" min={min} max={max} value={Number.isNaN(value) ? "" : value} onChange={(e) => onChange(whole(e.target.value))} className="w-32 text-right tabular" />
    </FormField>
  );
}

export function GeneralSection({ draft, change }: SectionProps) {
  const set = <K extends keyof FinanceSettings["general"]>(key: K, value: FinanceSettings["general"][K]) => change((s) => ({ ...s, general: { ...s.general, [key]: value } }));
  return (
    <Card title="General" icon={FileText} subtitle="The counter and the monthly cycle.">
      <div className="space-y-4">
        <FormField label="Counter name" error={!draft.general.counterName.trim() ? "Name the counter." : undefined}>
          <Input value={draft.general.counterName} onChange={(e) => set("counterName", e.target.value)} className="max-w-xs" />
        </FormField>
        <div className="flex flex-wrap gap-4">
          <NumberField label="Invoices generated on day" min={1} max={28} value={draft.general.billingDay} onChange={(n) => set("billingDay", n)} />
          <NumberField label="Fees due on day" min={1} max={28} value={draft.general.dueDay} onChange={(n) => set("dueDay", n)} />
        </div>
        <RuleToggleRow title="Send receipts to parents" description="Pre-selected at the counter (SMS + App)." checked={draft.general.autoSendReceipt} onCheckedChange={(v) => set("autoSendReceipt", v)} divided={false} />
        <AutoChip rule={`invoices are prepared on day ${draft.general.billingDay || "—"} and wait for confirmation`} />
      </div>
    </Card>
  );
}

export function MethodsSection({ draft, change }: SectionProps) {
  const none = !Object.values(draft.paymentMethods).some(Boolean);
  return (
    <Card title="Payment Methods" icon={CheckCircle2} subtitle="What the counter offers.">
      {METHOD_IDS.map((m) => (
        <RuleToggleRow key={m} icon={PAYMENT_METHOD[m].icon} title={PAYMENT_METHOD[m].label} checked={draft.paymentMethods[m]} onCheckedChange={(v) => change((s) => ({ ...s, paymentMethods: { ...s.paymentMethods, [m]: v } }))} />
      ))}
      {none && <Callout tone="warning">Keep at least one payment method on.</Callout>}
    </Card>
  );
}

export function LateFeesSection({ draft, change }: SectionProps) {
  const set = <K extends keyof FinanceSettings["lateFee"]>(key: K, value: FinanceSettings["lateFee"][K]) => change((s) => ({ ...s, lateFee: { ...s.lateFee, [key]: value } }));
  return (
    <Card title="Late Fees" icon={History} subtitle="Applied only after a preview is confirmed.">
      <div className="space-y-4">
        <RuleToggleRow title="Charge late fees" checked={draft.lateFee.enabled} onCheckedChange={(v) => set("enabled", v)} divided={false} />
        <div className="flex flex-wrap gap-4">
          <NumberField label="Percent of the overdue amount" min={0} max={50} value={draft.lateFee.percent} onChange={(n) => set("percent", n)} />
          <NumberField label="After days overdue" min={0} max={365} value={draft.lateFee.afterDays} onChange={(n) => set("afterDays", n)} />
          <NumberField label="Applied on day of month" min={1} max={28} value={draft.lateFee.applyDay} onChange={(n) => set("applyDay", n)} />
        </div>
        {draft.lateFee.enabled ? <AutoChip rule={lateFeeText(draft.lateFee)} /> : <p className="text-sm text-fg-muted">No late fees are proposed.</p>}
      </div>
    </Card>
  );
}

const CHANNELS: { id: ReminderChannel; label: string }[] = [
  { id: "app", label: "App" },
  { id: "sms", label: "SMS" },
  { id: "call", label: "Call list" },
];

export function RemindersSection({ draft, change }: SectionProps) {
  const update = (id: string, patch: Partial<FinanceSettings["reminders"][number]>) => change((s) => ({ ...s, reminders: s.reminders.map((r) => (r.id === id ? { ...r, ...patch } : r)) }));
  return (
    <Card title="Reminders" icon={History} subtitle="Sent automatically around each due date." actions={<AutoChip />}>
      <ul className="divide-y divide-border">
        {draft.reminders.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-3 py-3">
            <Switch checked={r.enabled} onCheckedChange={(enabled) => update(r.id, { enabled })} aria-label={`Reminder ${r.label}`} />
            <div className="min-w-[10rem] flex-1">
              <p className="text-sm font-medium text-fg">{r.label}</p>
              <p className="text-xs text-fg-muted">{r.note}</p>
            </div>
            <fieldset className="flex gap-3" disabled={!r.enabled}>
              <legend className="sr-only">Channels for {r.label}</legend>
              {CHANNELS.map((c) => (
                <label key={c.id} className="flex items-center gap-1.5 text-body text-fg">
                  <Checkbox
                    checked={r.channels.includes(c.id)}
                    disabled={!r.enabled}
                    onCheckedChange={(v) => {
                      const channels = v === true ? [...r.channels, c.id] : r.channels.filter((x) => x !== c.id);
                      if (channels.length) update(r.id, { channels, note: CHANNELS.filter((x) => channels.includes(x.id)).map((x) => x.label).join(" + ") });
                    }}
                  />
                  {c.label}
                </label>
              ))}
            </fieldset>
          </li>
        ))}
      </ul>
    </Card>
  );
}

const APPROVAL_LABEL: Record<ApprovalRuleKind, { always: string; above: string }> = {
  refund: { always: "Refunds always need approval", above: "Refunds above" },
  discount: { always: "Every discount needs approval", above: "Discounts per month above" },
  void: { always: "Void receipts", above: "Voids above" },
  expense: { always: "Every expense needs approval", above: "Expenses above" },
};

function Threshold({ rule, onChange }: { rule: ApprovalRule; onChange: (amount: number) => void }) {
  const [text, setText] = useState(() => moneyInput(rule.threshold));
  const [seen, setSeen] = useState(rule.threshold);
  // Reset and Discard change the value from outside.
  if (seen !== rule.threshold) {
    setSeen(rule.threshold);
    if (parseMoney(text) !== rule.threshold) setText(moneyInput(rule.threshold));
  }
  const parsed = parseMoney(text);
  return (
    <Input
      inputMode="decimal"
      aria-label={`${APPROVAL_LABEL[rule.kind].above} (rupees; 0 means always)`}
      aria-invalid={parsed === null || undefined}
      disabled={!rule.enabled}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const next = parseMoney(e.target.value);
        if (next !== null) onChange(next);
      }}
      className="w-28 text-right tabular"
    />
  );
}

export function ApprovalsSection({ draft, change }: SectionProps) {
  const update = (kind: ApprovalRuleKind, patch: Partial<ApprovalRule>) => change((s) => ({ ...s, approvals: s.approvals.map((r) => (r.kind === kind ? { ...r, ...patch } : r)) }));
  return (
    <Card title="Approval Rules" icon={ShieldCheck} subtitle="Maker–checker: whoever asks can never approve.">
      <ul className="divide-y divide-border">
        {draft.approvals.map((rule) => (
          <li key={rule.kind} className="flex flex-wrap items-center gap-3 py-3">
            <Switch checked={rule.enabled} onCheckedChange={(enabled) => update(rule.kind, { enabled })} aria-label={`Approval for ${rule.kind}s`} />
            <div className="min-w-[11rem] flex-1">
              <p className="text-sm font-medium text-fg">{rule.threshold ? `${APPROVAL_LABEL[rule.kind].above} ${formatMoney(rule.threshold)}` : APPROVAL_LABEL[rule.kind].always}</p>
              {!rule.enabled && <p className="text-xs text-danger">Off: applied at once, only logged.</p>}
            </div>
            <label className="flex items-center gap-2 text-xs text-fg-muted">
              Above ({currencySymbol()})
              <Threshold rule={rule} onChange={(threshold) => update(rule.kind, { threshold })} />
            </label>
            <label className="flex items-center gap-2 text-xs text-fg-muted">
              Approver
              <PremiumSelect
                size="pill"
                aria-label={`Approver for ${rule.kind}s`}
                value={rule.approver}
                disabled={!rule.enabled}
                onChange={(approver) => update(rule.kind, { approver: approver as ApprovalRule["approver"] })}
                options={(["principal", "accountant"] as const).map((r) => ({ value: r, label: ROLE_LABEL[r] }))}
                className="w-36"
              />
            </label>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function ReceiptsSection({ draft, change, nextSeq, fiscalYear }: SectionProps & { nextSeq: number; fiscalYear: number }) {
  const example = (format: string) => (formatProblem(format) ? "—" : formatNumber(format, fiscalYear, nextSeq));
  return (
    <Card title="Receipts & Invoices" icon={FileText} subtitle="Receipt numbering and format settings.">
      <div className="space-y-4">
        {(
          [
            ["receiptFormat", "Receipt Number Format"],
            ["invoiceFormat", "Invoice Number Format"],
          ] as const
        ).map(([key, label]) => (
          <div key={key} className="flex flex-wrap items-start gap-3">
            <FormField label={label} hint="{FY} = fiscal year, {000000} = sequence" error={formatProblem(draft[key]) ?? undefined} className="min-w-[14rem] flex-1">
              <Input value={draft[key]} onChange={(e) => change((s) => ({ ...s, [key]: e.target.value }))} className="font-medium tabular" />
            </FormField>
            <div className="rounded-control bg-primary-soft px-3 py-2" aria-live="polite">
              <p className="text-xs text-primary">Example:</p>
              <p className="text-sm font-semibold tabular text-fg">{example(draft[key])}</p>
            </div>
          </div>
        ))}
        <div className="flex flex-wrap items-end gap-6">
          <p className="pb-2 text-xs text-fg-muted">
            The fiscal year starts on <strong className="text-fg">{fiscalStartName()}</strong>; months show as <strong className="text-fg">{monthLabel("2025-12")}</strong> and days as {formatDate("2025-12-05")}. Change these in{" "}
            <Link to="/settings/regional?field=regional.fiscalYearStart" className="font-medium text-primary hover:underline">
              Settings › Regional
            </Link>
            .
          </p>
        </div>
        <Callout tone="warning" icon={Lock}>
          Receipts cannot be edited — only voided with reason.
        </Callout>
      </div>
    </Card>
  );
}

const FILTERS: { value: AuditArea | "all"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "payments", label: "Payments" },
  { value: "rules", label: "Rules" },
  { value: "approvals", label: "Approvals" },
  { value: "billing", label: "Billing" },
  { value: "expenses", label: "Expenses" },
];
const PAGE_SIZE = 10;
const financeRoleLabel = (role: string) => ROLE_LABEL[role as keyof typeof ROLE_LABEL] ?? role;

/** Every change, newest first. Entries are appended only. */
export function AuditLogCard({ area, onArea }: { area: AuditArea | "all"; onArea: (area: AuditArea | "all") => void }) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const query = useFinanceAudit({ area, search, page, pageSize: PAGE_SIZE });
  return (
    <Card
      title="Audit Log"
      icon={History}
      subtitle="Complete history of changes in your finance module."
      wrapHeader
      actions={
        <StatusChip tone="success" size="md">
          <Lock className="h-3.5 w-3.5" aria-hidden />
          Tamper-proof
        </StatusChip>
      }
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl variant="pills" size="xs" ariaLabel="Kind of change" value={area} onChange={(v) => { onArea(v); setPage(1); }} options={FILTERS} />
          <SearchField value={search} onChange={(v) => { setSearch(v); setPage(1); }} label="Search the audit log" placeholder="Search item or user…" className="w-60" />
        </div>
        <AsyncContent query={query} skeleton={<TableSkeleton rows={6} />} isEmpty={(d) => d.total === 0} empty={{ title: "No entries match", icon: History }}>
          {(d) => <AuditLogTable rows={d.rows} actionMeta={(a) => AUDIT_ACTION[a]} roleLabel={financeRoleLabel} pagination={{ page, pageSize: PAGE_SIZE, total: d.total, onPageChange: setPage, itemLabel: "entries" }} />}
        </AsyncContent>
      </div>
    </Card>
  );
}
