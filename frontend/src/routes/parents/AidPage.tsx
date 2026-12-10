import { useMemo, useState } from "react";
import { Plus, Scale } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { PageHeader } from "@/components/layout/PageHeader";
import { AidRulesDrawer, NewAidDialog, ScorePill } from "@/components/parents/aid/AidParts";
import { AID_STATUS, AID_TYPE } from "@/components/parents/aid/aidMeta";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { PersonAvatar } from "@/components/ui/avatar";
import { AvatarGroup } from "@/components/ui/avatar-group";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { SearchField } from "@/components/ui/FilterBar";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { useAid } from "@/hooks/parents/useParentTools";
import { useFormat } from "@/hooks/useFormat";
import { useUrlState } from "@/hooks/useUrlState";
import { sessionCan } from "@/services/accessSession";
import type { AidRow } from "@/services/parentToolsService";
import type { AidStatus, AidType } from "@/types/parents";

const TAB_STATUS: Record<string, AidStatus[] | null> = {
  submitted: ["submitted"],
  review: ["under-review"],
  info: ["needs-info"],
  decided: ["approved", "partially-approved", "rejected"],
  all: null,
};
const TAB_LABEL: Record<string, string> = { submitted: "Submitted", review: "Under review", info: "Needs info", decided: "Decided", all: "All" };

/** Parents › Financial Aid: applications for fee support, reviewed and approved by two people. */
export function AidPage() {
  const format = useFormat();
  const navigate = useNavigate();
  const [state, update] = useUrlState({ tab: "review", q: "", type: "", rules: "" });
  const aid = useAid();
  const [adding, setAdding] = useState(false);
  const rows = useMemo(() => aid.data?.rows ?? [], [aid.data]);

  const counts = useMemo(() => Object.fromEntries(Object.entries(TAB_STATUS).map(([k, s]) => [k, s ? rows.filter((r) => s.includes(r.status)).length : rows.filter((r) => r.status !== "draft").length])), [rows]);
  const shown = useMemo(() => {
    const s = TAB_STATUS[state.tab];
    const term = state.q.trim().toLowerCase();
    return rows.filter(
      (r) =>
        r.status !== "draft" &&
        (!s || s.includes(r.status)) &&
        (!state.type || r.type === state.type) &&
        (!term || r.familyName.toLowerCase().includes(term) || r.number.toLowerCase().includes(term) || r.parent.name.toLowerCase().includes(term) || r.children.some((c) => c.firstName.toLowerCase().includes(term))),
    );
  }, [rows, state.tab, state.q, state.type]);

  const money = (rupees: number) => format.money(rupees * 100);
  const columns: DataTableColumn<AidRow>[] = [
    {
      key: "family",
      header: "Family",
      card: "title",
      sortValue: (r) => r.familyName,
      render: (r) => (
        <div className="flex min-w-0 items-center gap-3">
          <PersonAvatar name={r.parent.name} src={r.parent.photo ?? undefined} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-medium text-fg">{r.familyName}</p>
            <p className="truncate text-xs text-fg-muted">{r.number} · {r.parent.name}</p>
          </div>
        </div>
      ),
    },
    { key: "children", header: "Children", showFrom: 820, render: (r) => <span className="text-sm text-fg">{r.children.map((c) => `${c.firstName} · ${c.label}`).join(", ")}</span> },
    { key: "type", header: "Type", render: (r) => <span className="text-sm text-fg-muted">{AID_TYPE[r.type]}</span> },
    { key: "asked", header: "Requested", align: "right", sortValue: (r) => r.requestedPercent ?? r.requestedAmount ?? 0, render: (r) => <span className="tabular text-sm font-medium">{r.requestedPercent ? `${r.requestedPercent}%` : r.requestedAmount ? money(r.requestedAmount) : "—"}</span> },
    { key: "score", header: "Score", align: "center", sortValue: (r) => r.score, render: (r) => <ScorePill score={r.score} /> },
    {
      key: "reviewers",
      header: "Reviewers",
      showFrom: 1000,
      render: (r) =>
        r.reviewers.length ? <AvatarGroup items={r.reviewers.map((x, i) => ({ id: `${x.id}-${i}`, name: `${x.name} (${x.step === "recommend" ? "recommended" : "approved"})` }))} size="xs" maxVisible={3} /> : <span className="text-xs text-fg-muted">None yet</span>,
    },
    {
      key: "status",
      header: "Status",
      sortValue: (r) => r.status,
      render: (r) => (
        <span className="inline-flex flex-wrap items-center gap-1">
          <StatusChip tone={AID_STATUS[r.status].tone}>{AID_STATUS[r.status].label}</StatusChip>
          {r.awaitingApproval && <StatusChip tone="warning">Awaiting approval</StatusChip>}
        </span>
      ),
    },
    { key: "submitted", header: "Submitted", showFrom: 1100, sortValue: (r) => r.submittedAt ?? "", render: (r) => <span className="text-sm text-fg-muted">{r.submittedAt ? format.date(r.submittedAt) : "—"}</span> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        title="Financial Aid"
        description="Applications for fee support — reviewed fairly, approved by two people, applied to fees automatically."
        actions={
          <>
            <Button variant="outline" size="lg" shape="pill" onClick={() => update({ rules: "1" })}>
              <Scale aria-hidden />
              Aid Rules
            </Button>
            <Button size="lg" shape="pill" onClick={() => setAdding(true)}>
              <Plus aria-hidden />
              New Application
            </Button>
          </>
        }
      />

      <Stagger className="space-y-grid">
        <AsyncContent query={aid} skeleton={<div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <KpiCardSkeleton key={i} />)}</div>} frame={(n) => <Card className="p-card">{n}</Card>}>
          {(d) => (
            <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
              <StaggerItem>
                <KpiCard highlighted label="Applications this year" value={d.kpis.total} format={format.number} footer={<p className="text-body text-primary-foreground/80">from families asking for support</p>} />
              </StaggerItem>
              <StaggerItem>
                <KpiCard label="Under review" value={d.kpis.underReview} format={format.number} footer={<button type="button" onClick={() => update({ tab: "review" })} className="text-body text-fg-muted hover:text-primary hover:underline">{d.rows.filter((r) => r.awaitingApproval).length} waiting for approval</button>} />
              </StaggerItem>
              <StaggerItem>
                <KpiCard label="Approved" value={d.kpis.approved} format={format.number} footer={<p className="text-body text-fg-muted">concessions applied in Fees</p>} />
              </StaggerItem>
              <StaggerItem>
                <KpiCard
                  label="Aid budget used"
                  value={money(d.kpis.budget.used)}
                  tone={d.kpis.budget.over ? "danger" : "default"}
                  footer={
                    <div className="w-full space-y-1.5">
                      <ProgressBar value={d.kpis.budget.used} max={d.kpis.budget.budget} tone={d.kpis.budget.pct >= 90 ? "warning" : "brand"} label={`Aid budget used: ${d.kpis.budget.pct}%`} />
                      <p className="text-body text-fg-muted">of {money(d.kpis.budget.budget)} · {money(d.kpis.budget.left)} left</p>
                    </div>
                  }
                />
              </StaggerItem>
            </div>
          )}
        </AsyncContent>

        <Card bodyClassName="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SegmentedControl
              options={Object.keys(TAB_STATUS).map((k) => ({ value: k, label: `${TAB_LABEL[k]} ${counts[k] ?? 0}` }))}
              value={state.tab}
              onChange={(tab) => update({ tab })}
              ariaLabel="Application status"
              semantics="tabs"
              variant="pills"
            />
            <div className="flex flex-wrap items-center gap-2">
              <SearchField value={state.q} onChange={(q) => update({ q })} placeholder="Family or number" label="Search applications" className="w-56" />
              <PremiumSelect aria-label="Type" size="pill" value={state.type} onChange={(type) => update({ type })} options={[{ value: "", label: "All types" }, ...(Object.keys(AID_TYPE) as AidType[]).map((value) => ({ value, label: AID_TYPE[value] }))]} />
            </div>
          </div>
          <DataTable
            caption="Financial aid applications"
            columns={columns}
            rows={shown}
            rowKey={(r) => r.id}
            loading={aid.isPending}
            error={aid.isError ? { onRetry: () => void aid.refetch() } : undefined}
            onRowClick={(r) => navigate(`/parents/aid/${r.id}`)}
            rowLabel={(r) => `Open ${r.number}, ${r.familyName}`}
            rowTone={(r) => (r.awaitingApproval && aid.data?.canApprove ? "warning" : undefined)}
            pageSize={20}
            cardsOnPhone
            empty={{ title: `No applications ${state.tab === "all" ? "yet" : `in "${TAB_LABEL[state.tab]}"`}`, description: state.q || state.type ? "Try clearing the search or type." : undefined }}
          />
        </Card>
      </Stagger>

      <NewAidDialog open={adding} onClose={() => setAdding(false)} />
      <AidRulesDrawer open={state.rules === "1"} onClose={() => update({ rules: "" })} canEdit={sessionCan("parents.aid.approve")} />
    </div>
  );
}
