import { useEffect, useState } from "react";
import { ArrowRight, CalendarClock, CalendarDays, FileText, Mail, Megaphone, MessageSquare, PieChart, Phone, Percent, Search, Settings2, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import { AutoChip, Money, StudentCell } from "@/components/finance/FinanceBits";
import { financePaths } from "@/components/finance/meta";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DateInput } from "@/components/ui/DateInput";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Drawer } from "@/components/ui/drawer";
import { SearchField } from "@/components/ui/FilterBar";
import { FormField } from "@/components/ui/form-field";
import { IconTile } from "@/components/ui/IconTile";
import { Input } from "@/components/ui/input";
import { ListSkeleton } from "@/components/ui/ListItem";
import { Pagination } from "@/components/ui/Pagination";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { Switch } from "@/components/ui/switch";
import {
  useCancelLateFees,
  useCreatePlan,
  useDuesSummary,
  useFinanceReference,
  useLateFeePreview,
  useRunLateFees,
  useSavePromise,
  useScheduleLateFees,
} from "@/hooks/finance/useFinance";
import { addDays, formatDate } from "@/lib/finance/calendar";
import { moneyInput, parseMoney } from "@/lib/finance/money";
import { formatMoney, currencySymbol } from "@/lib/format";
import { cn } from "@/lib/utils";
import { planInstalments } from "@/services/financeService";
import type { AgingBucketId, DefaulterRow, LateFeePreview } from "@/types/finance";

const BUCKET_FILL: Record<AgingBucketId, string> = { "0-15": "bg-success", "16-30": "bg-warning", "31-60": "bg-accent-orange", "60+": "bg-danger" };

/** Outstanding money by age, as one bar and a list; each row filters the table. */
export function AgingSummaryCard({ active, onSelect }: { active: string; onSelect: (bucket: AgingBucketId | "all") => void }) {
  const query = useDuesSummary();
  return (
    <Card title="Aging Summary" icon={PieChart} className="h-full" arrow={{ label: "Open the dues report", to: `${financePaths.reports}?type=dues-aging` }}>
      <AsyncContent query={query} skeleton={<ListSkeleton rows={4} />}>
        {(d) => (
          <div className="space-y-3">
            <div className="flex h-7 overflow-hidden rounded-control" aria-hidden>
              {d.aging.map((a) => (
                <div key={a.bucket} className={cn(BUCKET_FILL[a.bucket], "transition-[flex-grow] duration-slow ease-out")} style={{ flexGrow: a.amount, flexBasis: 0 }} />
              ))}
            </div>
            <ul className="divide-y divide-border">
              {d.aging.map((a) => (
                <li key={a.bucket}>
                  <button
                    type="button"
                    aria-pressed={active === a.bucket}
                    onClick={() => onSelect(active === a.bucket ? "all" : a.bucket)}
                    className={cn("grid w-full grid-cols-[auto_1fr_auto_3rem] items-center gap-2.5 rounded-control px-1.5 py-3 text-left text-sm text-fg transition-colors duration-fast hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60", active === a.bucket && "bg-primary-soft")}
                  >
                    <span aria-hidden className={cn("h-3 w-3 rounded-pill", BUCKET_FILL[a.bucket])} />
                    <span>
                      {a.label}
                      <span className="block text-xs text-fg-muted">{a.students} students</span>
                    </span>
                    <Money amount={a.amount} className="font-semibold" />
                    <span className="text-right text-xs tabular text-fg-muted">{a.percent}%</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </AsyncContent>
    </Card>
  );
}

const STEP_ICON: LucideIcon[] = [CalendarDays, MessageSquare, Phone, FileText];

export function ReminderScheduleCard() {
  const reference = useFinanceReference();
  const summary = useDuesSummary();
  const rules = [...(reference.data?.settings.reminders ?? [])].sort((a, b) => a.offsetDays - b.offsetDays);
  return (
    <Card title="Reminder Schedule" icon={Megaphone} className="h-full" actions={<AutoChip />} arrow={{ label: "Edit reminder rules", to: financePaths.settings("reminders") }}>
      <div className="flex h-full flex-col gap-4">
        {!reference.data ? (
          <Skeleton className="h-24 w-full rounded-tile" />
        ) : (
          <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {rules.map((rule, i) => (
              <li key={rule.id} className={cn("relative space-y-1", !rule.enabled && "opacity-60")}>
                <div className="flex items-center gap-2">
                  <IconTile icon={STEP_ICON[i % STEP_ICON.length]} tone="brand" round />
                  {i < rules.length - 1 && (
                    <span aria-hidden className="hidden flex-1 items-center text-info sm:flex">
                      <span className="h-px flex-1 bg-info/40" />
                      <ArrowRight className="-ml-1 h-3.5 w-3.5" />
                    </span>
                  )}
                </div>
                <p className="text-sm font-semibold text-fg">{rule.label}</p>
                <p className="text-xs text-fg">{rule.note}</p>
                <StatusChip tone={rule.enabled ? "success" : "neutral"}>{rule.enabled ? "Active" : "Off"}</StatusChip>
              </li>
            ))}
          </ol>
        )}
        {summary.data && (
          <div className="mt-auto flex flex-wrap items-center gap-3 border-t border-border pt-3 text-body text-fg">
            <Mail className="h-4 w-4 text-primary" aria-hidden />
            <span>{summary.data.remindersSent} reminders sent this month</span>
            <span>· {summary.data.deliveredPct}% delivered</span>
            <ProgressBar value={summary.data.deliveredPct} label={`${summary.data.deliveredPct}% of reminders delivered`} className="min-w-[6rem] flex-1" />
          </div>
        )}
      </div>
    </Card>
  );
}

function LateFeeRows({ preview, rows, waived, toggle }: { preview: LateFeePreview; rows: LateFeePreview["rows"]; waived: Set<string>; toggle: (id: string, on: boolean) => void }) {
  return (
    <table className="w-full text-body">
      <caption className="sr-only">Late fees to be charged on {formatDate(preview.applyDate)}</caption>
      <thead className="bg-surface-muted text-left text-xs text-fg-muted">
        <tr>
          <th scope="col" className="px-2 py-1.5">Student</th>
          <th scope="col" className="px-2 py-1.5">Class</th>
          <th scope="col" className="px-2 py-1.5 text-right">Current Due</th>
          <th scope="col" className="px-2 py-1.5 text-right">Late Fee</th>
          <th scope="col" className="px-2 py-1.5 text-right">Waive</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const off = waived.has(r.student.id);
          return (
            <tr key={r.student.id} className="border-b border-border">
              <td className="px-2 py-1">
                <StudentCell name={r.student.name} size="sm" />
              </td>
              <td className="px-2 py-1">{r.student.label}</td>
              <td className="px-2 py-1 text-right">
                <Money amount={r.due} />
              </td>
              <td className="px-2 py-1 text-right">
                <Money amount={r.fee} className={cn("font-medium", off && "text-fg-muted line-through")} />
              </td>
              <td className="px-2 py-1 text-right">
                <Switch checked={off} onCheckedChange={(on) => toggle(r.student.id, on)} disabled={Boolean(preview.scheduled)} aria-label={`Waive the late fee for ${r.student.name}`} />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

const ROWS_SHOWN = 3;
const PER_PAGE = 12;

/** Preview before apply: who would be charged, with per-student waivers, then a confirmation. */
export function LateFeeCard() {
  const query = useLateFeePreview();
  const schedule = useScheduleLateFees();
  const cancel = useCancelLateFees();
  const run = useRunLateFees();
  const [waived, setWaived] = useState<Set<string>>(new Set());
  const [drawer, setDrawer] = useState(false);
  const [confirm, setConfirm] = useState<"schedule" | "run" | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const scheduled = query.data?.scheduled;
  useEffect(() => {
    if (scheduled) setWaived(new Set(scheduled.waivedStudentIds));
  }, [scheduled]);
  const toggle = (id: string, on: boolean) =>
    setWaived((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  return (
    <Card id="late-fees" title="Late Fee Preview" icon={Percent} className="h-full scroll-mt-4">
      <AsyncContent query={query} skeleton={<ListSkeleton rows={4} />} isEmpty={(p) => !p || p.students === 0} empty={{ title: "No late fees to apply", description: "Nobody is past the grace period without one.", icon: Percent }}>
        {(p) => {
          if (!p) return null;
          const charged = p.rows.filter((r) => !waived.has(r.student.id));
          const total = charged.reduce((a, r) => a + r.fee, 0);
          const list = p.rows.filter((r) => !search || r.student.name.toLowerCase().includes(search.toLowerCase()) || r.student.label.toLowerCase() === search.toLowerCase());
          return (
            <div className="flex h-full flex-col gap-3">
              <p className="text-sm text-fg" aria-live="polite">
                <strong>{charged.length}</strong> students will be charged a late fee on {formatDate(p.applyDate)} · total <strong className="tabular">{formatMoney(total)}</strong>
                {waived.size > 0 && <span className="text-fg-muted"> · {waived.size} waived</span>}
              </p>
              <div className="overflow-x-auto">
                <LateFeeRows preview={p} rows={p.rows.slice(0, ROWS_SHOWN)} waived={waived} toggle={toggle} />
              </div>
              {p.scheduled ? (
                <div className="mt-auto flex flex-wrap items-center gap-2 rounded-tile bg-success-soft px-3 py-2">
                  <CalendarClock className="h-4 w-4 text-success" aria-hidden />
                  <p className="min-w-[10rem] flex-1 text-body font-medium text-success" role="status">
                    Scheduled for {formatDate(p.scheduled.applyDate)} by {p.scheduled.scheduledBy}
                  </p>
                  <Button variant="outline" size="xs" shape="pill" loading={cancel.isPending} onClick={() => cancel.mutate(undefined, { onSuccess: () => toast.success("Schedule cancelled.") })}>
                    Cancel
                  </Button>
                  <Button permission="fees.edit" size="xs" shape="pill" onClick={() => setConfirm("run")}>
                    Apply now
                  </Button>
                </div>
              ) : (
                <div className="mt-auto grid grid-cols-2 gap-3">
                  <Button variant="outline-primary" shape="pill" onClick={() => setDrawer(true)}>
                    Review all
                  </Button>
                  <Button permission="fees.edit" shape="pill" onClick={() => setConfirm("schedule")} disabled={!charged.length}>
                    <CalendarDays aria-hidden />
                    Apply on schedule
                  </Button>
                </div>
              )}
              <AutoChip rule={`${p.rule} · Audit logged`} />
              <Drawer
                open={drawer}
                onOpenChange={setDrawer}
                title={`Late fees on ${formatDate(p.applyDate)}`}
                description={`${p.rule}. Switch on “Waive” to leave a student out.`}
                footer={
                  <div className="flex w-full items-center justify-between gap-3">
                    <p className="text-sm text-fg">
                      <strong>{charged.length}</strong> students · <strong className="tabular">{formatMoney(total)}</strong>
                    </p>
                    <Button permission="fees.edit" shape="pill" disabled={!charged.length || Boolean(p.scheduled)} onClick={() => setConfirm("schedule")}>
                      Apply on schedule
                    </Button>
                  </div>
                }
              >
                <div className="space-y-3 p-5">
                  <SearchField value={search} onChange={(v) => { setSearch(v); setPage(1); }} label="Search by name or class" placeholder="Name or class…" />
                  {list.length === 0 ? <p className="flex items-center gap-2 text-sm text-fg-muted"><Search className="h-4 w-4" aria-hidden />No student matches.</p> : <LateFeeRows preview={p} rows={list.slice((page - 1) * PER_PAGE, page * PER_PAGE)} waived={waived} toggle={toggle} />}
                  <Pagination page={page} pageSize={PER_PAGE} total={list.length} onPageChange={setPage} itemLabel="students" />
                </div>
              </Drawer>
              <ConfirmDialog
                open={confirm === "schedule"}
                onOpenChange={(o) => !o && setConfirm(null)}
                icon={CalendarClock}
                title={`Charge ${charged.length} late fees on ${formatDate(p.applyDate)}?`}
                description={`${formatMoney(total)} in total.${waived.size ? ` ${waived.size} waived, and logged.` : ""} Each fee is added as a new invoice line.`}
                confirmLabel="Schedule"
                loading={schedule.isPending}
                onConfirm={() =>
                  schedule.mutate([...waived], {
                    onSuccess: (r) => {
                      toast.success(`Late fees scheduled for ${formatDate(r.applyDate)}.`);
                      setDrawer(false);
                    },
                    onSettled: () => setConfirm(null),
                  })
                }
              />
              <ConfirmDialog
                open={confirm === "run"}
                onOpenChange={(o) => !o && setConfirm(null)}
                icon={Percent}
                title="Apply the late fees now?"
                description={`${p.scheduled?.students ?? 0} students · ${formatMoney(p.scheduled?.total ?? 0)}. This can only be reversed with a waiver.`}
                confirmLabel="Apply now"
                loading={run.isPending}
                onConfirm={() =>
                  run.mutate(undefined, {
                    onSuccess: (r) => {
                      toast.success(`${r.charged} late fees added · ${formatMoney(r.total)}`);
                      setWaived(new Set());
                    },
                    onSettled: () => setConfirm(null),
                  })
                }
              />
            </div>
          );
        }}
      </AsyncContent>
    </Card>
  );
}

/** Split what is owed into monthly instalments. */
export function PlanDialog({ row, today, onOpenChange }: { row: DefaulterRow | null; today: string; onOpenChange: (open: boolean) => void }) {
  const create = useCreatePlan();
  const [count, setCount] = useState("3");
  const [firstDue, setFirstDue] = useState("");
  useEffect(() => {
    if (row) {
      setCount(String(row.plan?.instalments.length ?? 3));
      setFirstDue(today ? addDays(today, 9) : "");
    }
  }, [row, today]);
  const n = Number(count);
  const parts = row && firstDue ? planInstalments(row.due, n, firstDue) : [];
  return (
    <Dialog open={Boolean(row)} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-card border-border bg-surface">
        <DialogHeader>
          <DialogTitle>Payment plan · {row?.student.name}</DialogTitle>
          <DialogDescription>
            {row ? `${formatMoney(row.due)} outstanding` : ""}
            {row?.plan ? " · replaces the current plan" : ""}
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Instalments">
            <PremiumSelect aria-label="Instalments" value={count} onChange={setCount} options={[2, 3, 4, 6, 9, 12].map((x) => ({ value: String(x), label: `${x} months` }))} />
          </FormField>
          <FormField label="First due" error={firstDue && firstDue < today ? "Today or later." : undefined}>
            <DateInput value={firstDue} min={today} onChange={(e) => setFirstDue(e.target.value)} />
          </FormField>
        </div>
        <ol className="max-h-48 divide-y divide-border overflow-y-auto rounded-tile border border-border" aria-live="polite">
          {parts.map((p, i) => (
            <li key={p.dueDate} className="flex justify-between px-3 py-1.5 text-sm">
              <span>
                {i + 1}. {formatDate(p.dueDate)}
              </span>
              <Money amount={p.amount} className="font-medium" />
            </li>
          ))}
        </ol>
        <DialogFooter className="gap-2">
          <Button variant="outline" shape="pill" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button permission="fees.edit"
            shape="pill"
            loading={create.isPending}
            disabled={!firstDue || firstDue < today}
            onClick={() =>
              row &&
              create.mutate(
                { studentId: row.student.id, count: n, firstDue },
                {
                  onSuccess: () => {
                    toast.success("Payment plan saved.");
                    onOpenChange(false);
                  },
                },
              )
            }
          >
            Save plan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function PromiseDialog({ row, today, onOpenChange }: { row: DefaulterRow | null; today: string; onOpenChange: (open: boolean) => void }) {
  const save = useSavePromise();
  const [date, setDate] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  useEffect(() => {
    if (row) {
      setDate(row.promise?.date ?? (today ? addDays(today, 5) : ""));
      setAmount(moneyInput(row.promise ? Math.min(row.promise.amount, row.due) : row.due));
      setNote(row.promise?.note ?? "");
    }
  }, [row, today]);
  const value = parseMoney(amount);
  const amountError = row && (value === null || value <= 0 || value > row.due) ? `Up to ${formatMoney(row.due)}.` : undefined;
  return (
    <Dialog open={Boolean(row)} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm rounded-card border-border bg-surface">
        <DialogHeader>
          <DialogTitle>Promise to pay · {row?.student.name}</DialogTitle>
          <DialogDescription>What the family said they will pay, and when.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Date" error={date && date < today ? "Today or later." : undefined}>
              <DateInput value={date} min={today} onChange={(e) => setDate(e.target.value)} />
            </FormField>
            <FormField label={`Amount (${currencySymbol()})`} error={amountError}>
              <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="text-right tabular" />
            </FormField>
          </div>
          <FormField label="Note">
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" />
          </FormField>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" shape="pill" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button permission="fees.edit"
            shape="pill"
            loading={save.isPending}
            disabled={Boolean(amountError) || !date || date < today}
            onClick={() =>
              row &&
              value !== null &&
              save.mutate(
                { studentId: row.student.id, date, amount: value, note },
                {
                  onSuccess: () => {
                    toast.success("Promise recorded.");
                    onOpenChange(false);
                  },
                },
              )
            }
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ReminderRulesLink() {
  return (
    <Button asChild variant="outline-primary" size="lg" shape="pill">
      <Link to={financePaths.settings("reminders")}>
        <Settings2 aria-hidden />
        Reminder Rules
      </Link>
    </Button>
  );
}
