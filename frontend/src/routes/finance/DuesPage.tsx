import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Bell, CalendarCheck2, CalendarClock, CheckCircle2, Clock, HandCoins, MoreVertical, Phone, Send, ShieldCheck, UserRound, Users, Wallet, XCircle } from "lucide-react";
import { toast } from "sonner";

import { AgingSummaryCard, LateFeeCard, PlanDialog, PromiseDialog, ReminderRulesLink, ReminderScheduleCard } from "@/components/finance/dues/DuesWidgets";
import { FinancePage } from "@/components/finance/FinancePage";
import { Money, StudentCell } from "@/components/finance/FinanceBits";
import { financePaths } from "@/components/finance/meta";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { BulkActionBar } from "@/components/ui/BulkActionBar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DataTable, TableSkeleton, type DataTableColumn } from "@/components/ui/DataTable";
import { Dropdown } from "@/components/ui/Dropdown";
import { SearchField } from "@/components/ui/FilterBar";
import { IconButton, iconButtonVariants } from "@/components/ui/icon-button";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { useDefaulters, useDuesSummary, useFinanceReference, useSendAllReminders, useSendReminders } from "@/hooks/finance/useFinance";
import { useUrlState } from "@/hooks/useUrlState";
import { AGING_BUCKETS } from "@/lib/finance/aging";
import { daysBetween, formatDayMonth } from "@/lib/finance/calendar";
import { formatMoney } from "@/lib/format";
import type { AgingBucketId, DefaulterRow } from "@/types/finance";
import { useSensitiveView } from "@/hooks/audit/useSensitiveView";

const PAGE_SIZE = 8;
const STATUS = { overdue: { label: "Overdue", tone: "fin-overdue" }, due: { label: "Due", tone: "fin-due" }, plan: { label: "Plan", tone: "fin-partial" } } as const;
const telOf = (phone: string) => `tel:${phone.replace(/[^+\d]/g, "")}`;
const money = (n: number) => formatMoney(Math.round(n / 100) * 100);

const ago = (stamp: string, today: string) => {
  const days = daysBetween(stamp.slice(0, 10), today);
  return days <= 0 ? "today" : days === 1 ? "1 day ago" : `${days} days ago`;
};

/** Finance › Dues & Reminders: who owes what; reminders and late fees follow the school's rules. */
export function DuesPage() {
  const reference = useFinanceReference();
  const today = reference.data?.today ?? "";
  useSensitiveView({ key: "finance:dues", module: "fees", what: "Viewed fee amounts and parent contacts: dues" });
  const [url, setUrl] = useUrlState({ aging: "all", q: "", page: "1", send: "" });
  const bucket = (AGING_BUCKETS.some((b) => b.id === url.aging) ? url.aging : "all") as AgingBucketId | "all";
  const page = Math.max(1, Number(url.page) || 1);
  const summary = useDuesSummary();
  const list = useDefaulters({ bucket, search: url.q, page, pageSize: PAGE_SIZE });
  const send = useSendReminders();
  const sendAll = useSendAllReminders();
  const navigate = useNavigate();
  const { hash } = useLocation();
  const [selected, setSelected] = useState<string[]>([]);
  const [asking, setAsking] = useState<string[] | "all" | null>(url.send === "1" ? "all" : null);
  const [plan, setPlan] = useState<DefaulterRow | null>(null);
  const [promise, setPromise] = useState<DefaulterRow | null>(null);

  // "Review" on the hub points at the late fee preview.
  const ready = Boolean(summary.data);
  useEffect(() => {
    if (hash !== "#late-fees" || !ready) return;
    const t = window.setTimeout(() => document.getElementById("late-fees")?.scrollIntoView({ behavior: "smooth", block: "start" }), 400);
    return () => window.clearTimeout(t);
  }, [hash, ready]);

  const filterBucket = (b: AgingBucketId | "all") => {
    setUrl({ aging: b, page: "1" });
    setSelected([]);
  };
  const remind = (ids: string[]) => send.mutate({ studentIds: ids }, { onSuccess: (n) => toast.success(`Reminder sent to ${n} ${n === 1 ? "family" : "families"}.`) });
  const closeAsk = () => {
    setAsking(null);
    if (url.send) setUrl({ send: "" });
  };
  const askCount = asking === "all" ? (list.data?.total ?? 0) : (asking?.length ?? 0);

  const columns: DataTableColumn<DefaulterRow>[] = [
    { key: "student", header: "Student", card: "title", render: (r) => <StudentCell name={r.student.name} detail={`Class ${r.student.label}`} /> },
    { key: "parent", header: "Parent & Contact", render: (r) => <span className="text-xs"><span className="block text-fg">{r.student.guardianName}</span><a href={telOf(r.student.guardianPhone)} className="whitespace-nowrap text-fg-muted hover:text-primary">{r.student.guardianPhone}</a></span> },
    { key: "due", header: "Due Amount", align: "right", render: (r) => <Money amount={r.due} className="font-semibold text-fg" /> },
    {
      key: "oldest",
      header: "Oldest Due",
      render: (r) => (
        <span className="flex flex-col items-start gap-0.5">
          <StatusChip tone={r.days > 15 ? "fin-overdue" : r.days > 0 ? "fin-partial" : "fin-due"}>{r.days ? `${r.days} days` : `due ${formatDayMonth(r.oldestDueDate)}`}</StatusChip>
          <span className="pl-1 text-2xs text-fg-muted">{r.oldestMonth}</span>
        </span>
      ),
    },
    {
      key: "reminder",
      header: "Last Reminder",
      render: (r) =>
        r.lastReminder ? (
          <span className="whitespace-nowrap text-xs">
            <span className="block text-fg">
              {r.lastReminder.channel === "sms" ? "SMS" : "App"} · {ago(r.lastReminder.at, today)}
            </span>
            {r.lastReminder.status === "delivered" ? (
              <span className="flex items-center gap-1 text-success"><CheckCircle2 className="h-3 w-3" aria-hidden />delivered</span>
            ) : (
              <span className="flex items-center gap-1 text-danger"><XCircle className="h-3 w-3" aria-hidden />failed</span>
            )}
          </span>
        ) : (
          <span className="text-fg-muted">—</span>
        ),
    },
    { key: "promise", header: "Promise", render: (r) => (r.promise ? <span className="whitespace-nowrap text-xs">{formatDayMonth(r.promise.date)}</span> : <span className="text-fg-muted">—</span>) },
    { key: "status", header: "Status", render: (r) => <StatusChip tone={STATUS[r.status].tone}>{STATUS[r.status].label}</StatusChip> },
  ];

  return (
    <FinancePage
      crumbs={[{ label: "Dues" }]}
      title="Dues & Reminders"
      description="Who owes what — reminders and late fees run on your rules."
      actions={
        <>
          <ReminderRulesLink />
          <Button permission="fees.create" size="lg" shape="pill" onClick={() => setAsking(selected.length ? selected : "all")} disabled={!list.data?.total}>
            <Send aria-hidden />
            Send Reminder
          </Button>
        </>
      }
    >
      <Stagger className="space-y-grid">
        <StaggerItem>
          <AsyncContent query={summary} frame={(n) => <Card className="p-card">{n}</Card>} skeleton={<div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <KpiCardSkeleton key={i} tile />)}</div>}>
            {(d) => (
              <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
                <KpiCard highlighted iconStyle="tile" icon={Wallet} label="Total Outstanding" value={d.outstanding} valueSize="lg" format={money} sparkline={d.trend} arrow={{ label: "Show all dues", onClick: () => filterBucket("all") }} footer={<span className="inline-block rounded-pill bg-surface/15 px-3 py-1 text-body font-medium text-primary-foreground">{d.students} students</span>} />
                <KpiCard iconStyle="tile" icon={Clock} tone="danger" label="Overdue > 30 days" value={d.over30} valueSize="lg" format={money} arrow={{ label: "Show 31–60 days", onClick: () => filterBucket("31-60") }} footer={<StatusChip tone="danger" size="md"><Users className="h-3.5 w-3.5" aria-hidden />{d.over30Students} students</StatusChip>} />
                <KpiCard iconStyle="tile" icon={CalendarCheck2} iconTone="info" label="Promised to Pay" value={d.promised} arrow={{ label: "Open the defaulter list", onClick: () => filterBucket("all") }} footer={<StatusChip tone="info" size="md"><span className="tabular">{formatMoney(d.promisedAmount)}</span></StatusChip>} />
                <KpiCard iconStyle="tile" wrapLabel icon={ShieldCheck} label="Payment Plans Active" value={d.plans} arrow={{ label: "Open the defaulter list", onClick: () => filterBucket("all") }} footer={<p className="text-xs text-fg-muted">instalments agreed with families</p>} />
              </div>
            )}
          </AsyncContent>
        </StaggerItem>

        <div className="grid items-start gap-grid xl:grid-cols-dues">
          <StaggerItem>
            <Card title="Defaulters" icon={Users} wrapHeader actions={<SearchField value={url.q} onChange={(q) => q !== url.q && setUrl({ q, page: "1" })} label="Search by student, parent or phone" placeholder="Search…" className="w-48" />}>
              <div className="space-y-3">
                <SegmentedControl variant="pills" size="xs" ariaLabel="Age of the oldest due" value={bucket} onChange={filterBucket} options={[{ value: "all", label: "All" }, ...AGING_BUCKETS.map((b) => ({ value: b.id, label: b.label }))]} />
                <AsyncContent query={list} skeleton={<TableSkeleton rows={PAGE_SIZE} />} isEmpty={(d) => d.total === 0} empty={{ title: "Nobody owes money here", icon: Users }}>
                  {(d) => (
                    <DataTable
                      empty={{ title: "No unpaid fees match", description: "Everyone shown has paid, or the filters hide them." }} caption="Students with unpaid fees"
                      density="tight"
                      cardsOnPhone
                      columns={columns}
                      rows={d.rows}
                      rowKey={(r) => r.student.id}
                      selection={{ selected, onChange: setSelected }}
                      pagination={{ page, pageSize: PAGE_SIZE, total: d.total, onPageChange: (p) => setUrl({ page: String(p) }), itemLabel: "students" }}
                      rowActions={(r) => (
                        <span className="flex items-center justify-end gap-0.5">
                          <a href={telOf(r.student.guardianPhone)} aria-label={`Call ${r.student.guardianName}`} title="Call" className={iconButtonVariants({ variant: "outline", size: "xs" })}>
                            <Phone aria-hidden />
                          </a>
                          <IconButton icon={Bell} size="xs" variant="outline" label={`Remind ${r.student.guardianName}`} onClick={() => remind([r.student.id])} disabled={send.isPending} />
                          <IconButton icon={CalendarClock} size="xs" variant="outline" label={`Payment plan for ${r.student.name}`} onClick={() => setPlan(r)} />
                          <Dropdown
                            onSelect={(v) => {
                              if (v === "collect") navigate(financePaths.collect(r.student.id));
                              else if (v === "promise") setPromise(r);
                              else navigate(r.student.id.startsWith("stu-") ? `/students/${r.student.id}?tab=fees` : financePaths.assign("student") + `&student=${r.student.id}`);
                            }}
                            items={[
                              { value: "collect", label: "Collect fee", icon: HandCoins },
                              { value: "promise", label: "Record promise", icon: CalendarCheck2 },
                              { value: "profile", label: "Student's fees", icon: UserRound },
                            ]}
                            trigger={<IconButton icon={MoreVertical} size="xs" label={`More for ${r.student.name}`} />}
                          />
                        </span>
                      )}
                    />
                  )}
                </AsyncContent>
                <BulkActionBar className="justify-center" count={selected.length} onClear={() => setSelected([])} actions={[{ label: "Send reminder", permission: "fees.create", icon: Send, onClick: () => setAsking(selected) }]} />
              </div>
            </Card>
          </StaggerItem>
          <StaggerItem>
            <AgingSummaryCard active={bucket} onSelect={filterBucket} />
          </StaggerItem>
        </div>

        <div className="grid gap-grid xl:grid-cols-2">
          <StaggerItem>
            <ReminderScheduleCard />
          </StaggerItem>
          <StaggerItem>
            <LateFeeCard />
          </StaggerItem>
        </div>
      </Stagger>

      <ConfirmDialog
        open={asking !== null}
        onOpenChange={(o) => !o && closeAsk()}
        icon={Send}
        title={`Send a reminder to ${askCount} ${askCount === 1 ? "family" : "families"}?`}
        description={asking === "all" ? (bucket === "all" ? "Everyone who owes fees, by SMS." : `Everyone in ${AGING_BUCKETS.find((b) => b.id === bucket)?.label}, by SMS.`) : "The selected students' parents, by SMS."}
        confirmLabel="Send"
        loading={send.isPending || sendAll.isPending}
        onConfirm={() => {
          const done = (n: number) => {
            toast.success(`Reminder sent to ${n} ${n === 1 ? "family" : "families"}.`);
            setSelected([]);
            closeAsk();
          };
          if (asking === "all") sendAll.mutate(bucket, { onSuccess: done });
          else if (asking) send.mutate({ studentIds: asking }, { onSuccess: done });
        }}
      />
      <PlanDialog row={plan} today={today} onOpenChange={(o) => !o && setPlan(null)} />
      <PromiseDialog row={promise} today={today} onOpenChange={(o) => !o && setPromise(null)} />
    </FinancePage>
  );
}
