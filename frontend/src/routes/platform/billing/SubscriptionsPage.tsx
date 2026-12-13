/** Plans & Billing › Subscriptions: every school's plan, status, renewal and usage. */
import { useMemo, useState } from "react";
import { BellRing, Download, Repeat } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { BulkActionBar } from "@/components/ui/BulkActionBar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { FilterBar, SearchField } from "@/components/ui/FilterBar";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusChip } from "@/components/ui/StatusChip";
import { BillingPage } from "@/components/platform/billing/BillingPage";
import { Money, SubscriptionStatusChip, UsageMeter } from "@/components/platform/billing/BillingBits";
import { ChangePlanDrawer } from "@/components/platform/billing/ChangePlanDrawer";
import { STATUS_LABEL, SUBSCRIPTION_TONE, billingPaths, cycleWord } from "@/components/platform/billing/meta";
import { usePlatformCan } from "@/components/platform/usePlatformCan";
import { useBillingActions, useBillingPlans, useSubscriptions } from "@/hooks/useBilling";
import { useUrlState } from "@/hooks/useUrlState";
import { downloadTable } from "@/lib/exportTable";
import { currencySymbol, formatDate } from "@/lib/format";
import type { SubscriptionRow } from "@/services/platform/billingService";
import type { SubscriptionStatus } from "@/types/billing";

const STATUSES: SubscriptionStatus[] = ["trial", "active", "past-due", "grace", "suspended", "cancelled"];

function renewalText(r: SubscriptionRow) {
  if (r.status === "cancelled") return <span className="text-fg-muted">Ended</span>;
  if (r.status === "trial") return <span>Trial ends {r.trialEndsAt ? formatDate(r.trialEndsAt) : "—"}</span>;
  if (r.dueSince && r.status !== "active") return <span className="text-warning">Due since {formatDate(r.dueSince)}</span>;
  if (r.cancelAtPeriodEnd) return <span className="text-warning">Cancels {r.daysLeft !== null ? `in ${r.daysLeft} days` : ""}</span>;
  return r.renewal ? formatDate(r.renewal) : "—";
}

const COLUMNS: DataTableColumn<SubscriptionRow>[] = [
  {
    key: "school",
    header: "School",
    sortValue: (r) => r.schoolName,
    card: "title",
    render: (r) => (
      <div className="min-w-0">
        <p className="truncate font-medium text-fg">{r.schoolName}</p>
        <p className="truncate text-xs text-fg-muted">{r.district || (r.tenant ? "New school" : "")}</p>
      </div>
    ),
  },
  { key: "plan", header: "Plan", sortValue: (r) => r.planName, render: (r) => (<div><p className="text-fg">{r.planName}</p><p className="text-xs text-fg-muted">{cycleWord(r.cycle)}{r.discountLabel ? ` · ${r.discountLabel}` : ""}</p></div>) },
  { key: "status", header: "Status", sortValue: (r) => STATUSES.indexOf(r.status), render: (r) => <SubscriptionStatusChip status={r.status} /> },
  { key: "amount", header: "Price", align: "right", sortValue: (r) => r.annual, render: (r) => (<div className="text-right"><Money amount={r.amount} className="text-fg" /><p className="text-xs text-fg-muted">per {r.cycle === "yearly" ? "year" : "month"}</p></div>) },
  { key: "renewal", header: "Renews", sortValue: (r) => r.renewal ?? r.trialEndsAt ?? "9999", render: renewalText, hideOnMobile: true },
  { key: "usage", header: "Students", width: "11rem", sortValue: (r) => (r.studentLimit ? r.students / r.studentLimit : 0), render: (r) => r.usage[0] && <UsageMeter compact item={r.usage[0]} />, hideOnMobile: true },
  { key: "balance", header: "Balance", align: "right", sortValue: (r) => r.balance, render: (r) => (r.balance ? <Money amount={r.balance} className="font-medium text-warning" /> : <span className="text-fg-muted">—</span>), hideOnMobile: true },
];

export function SubscriptionsPage() {
  const query = useSubscriptions();
  const plans = useBillingPlans().data ?? [];
  const navigate = useNavigate();
  const canManage = usePlatformCan("platform.subscriptions.manage");
  const { sendReminder } = useBillingActions();
  const [url, setUrl] = useUrlState({ status: "all", plan: "", cycle: "", usage: "", q: "" });
  const [selected, setSelected] = useState<string[]>([]);
  const [changing, setChanging] = useState<string | null>(null);
  const all = useMemo(() => query.data ?? [], [query.data]);

  const filtered = all.filter(
    (r) =>
      (!url.plan || r.planId === url.plan) &&
      (!url.cycle || r.cycle === url.cycle) &&
      (!url.usage || (url.usage === "near" ? r.usage[0]?.state !== "ok" && r.status !== "cancelled" : r.usageState !== "ok")) &&
      (!url.q || `${r.schoolName} ${r.district}`.toLowerCase().includes(url.q.toLowerCase())),
  );
  const rows = filtered.filter((r) => url.status === "all" || r.status === url.status);
  const countOf = (s: SubscriptionStatus) => filtered.filter((r) => r.status === s).length;

  const exportRows = (list: SubscriptionRow[]) => {
    const sym = currencySymbol();
    downloadTable(
      {
        filename: "subscriptions",
        sheet: "Subscriptions",
        headers: ["School", "District", "Plan", "Cycle", "Status", `Price per period (${sym})`, `Per year (${sym})`, "Renews", "Students", "Student limit", `Balance (${sym})`],
        rows: list.map((r) => [r.schoolName, r.district, r.planName, r.cycle, STATUS_LABEL[r.status], r.amount / 100, r.annual / 100, r.renewal ?? r.trialEndsAt ?? "", r.students, r.studentLimit, r.balance / 100]),
      },
      "excel",
    )
      .then(() => toast.success(`${list.length} subscriptions downloaded.`))
      .catch(() => toast.error("Couldn't create the file."));
  };

  const remind = async (ids: string[]) => {
    const results = await Promise.allSettled(ids.map((id) => sendReminder.mutateAsync(id)));
    const sent = results.filter((r) => r.status === "fulfilled").length;
    toast.success(`${sent} ${sent === 1 ? "reminder" : "reminders"} sent.`);
    setSelected([]);
  };

  return (
    <BillingPage
      title="Subscriptions"
      description="Every school's plan, renewal and usage."
      actions={
        <Button variant="outline" shape="pill" size="lg" onClick={() => exportRows(rows)} disabled={!rows.length}>
          <Download aria-hidden />
          Export
        </Button>
      }
    >
      <Card>
        <div className="space-y-4 p-card">
          <div className="-mx-1 overflow-x-auto px-1">
            <SegmentedControl
              ariaLabel="Status"
              size="sm"
              value={url.status}
              onChange={(v) => (setUrl({ status: v }), setSelected([]))}
              options={[{ value: "all", label: "All", count: filtered.length }, ...STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s], count: countOf(s), tone: SUBSCRIPTION_TONE[s] === "danger" ? ("danger" as const) : undefined }))]}
            />
          </div>
          <FilterBar
            leading={<SearchField value={url.q} onChange={(q) => setUrl({ q })} label="Search schools" placeholder="Search schools…" />}
            filters={[
              { key: "plan", label: "Plan", value: url.plan, onChange: (plan) => setUrl({ plan }), allLabel: "All plans", options: plans.map(({ plan }) => ({ value: plan.id, label: plan.name })) },
              { key: "cycle", label: "Cycle", value: url.cycle, onChange: (cycle) => setUrl({ cycle }), allLabel: "Any cycle", options: [{ value: "yearly", label: "Yearly" }, { value: "monthly", label: "Monthly" }] },
              { key: "usage", label: "Usage", value: url.usage, onChange: (usage) => setUrl({ usage }), allLabel: "Any usage", options: [{ value: "near", label: "Near the student limit" }, { value: "any", label: "Near any limit" }] },
            ]}
            onClearAll={() => setUrl({ plan: "", cycle: "", usage: "", q: "" })}
          />
          <DataTable
            caption="Subscriptions"
            columns={COLUMNS}
            rows={rows}
            rowKey={(r) => r.id}
            loading={query.isPending}
            error={query.isError ? { message: query.error.message, onRetry: () => void query.refetch() } : undefined}
            onRowClick={(r) => navigate(billingPaths.subscription(r.id))}
            selection={canManage ? { selected, onChange: setSelected } : undefined}
            cardsOnPhone
            pageSize={15}
            empty={{ title: "No subscriptions match", description: "Try another status or clear the filters." }}
            rowActions={(r) =>
              canManage && r.status !== "cancelled" ? (
                <Button size="xs" variant="ghost" shape="pill" onClick={(e) => (e.stopPropagation(), setChanging(r.id))}>
                  Change plan
                </Button>
              ) : r.status === "cancelled" ? (
                <StatusChip tone="neutral">Ended</StatusChip>
              ) : null
            }
          />
        </div>
      </Card>
      <BulkActionBar
        count={selected.length}
        onClear={() => setSelected([])}
        actions={[
          { label: "Send reminder", icon: BellRing, onClick: () => void remind(selected) },
          { label: "Export", icon: Download, onClick: () => exportRows(all.filter((r) => selected.includes(r.id))) },
          ...(selected.length === 1 ? [{ label: "Change plan", icon: Repeat, onClick: () => setChanging(selected[0]) }] : []),
        ]}
      />
      <ChangePlanDrawer subscriptionId={changing} open={!!changing} onOpenChange={(o) => !o && setChanging(null)} />
    </BillingPage>
  );
}
