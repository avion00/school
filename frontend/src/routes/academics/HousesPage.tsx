import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Flag, ListOrdered, Plus, Shield, Wand2 } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { HouseCard, HouseLeaderboard, RecentPoints, type HouseBoard, type HouseView } from "@/components/academics/HouseCards";
import { AssignDialog, AutoAssignDialog, AwardDialog, HouseDrawer } from "@/components/academics/HouseDialogs";
import { ReadOnlyNotice, YearSelect } from "@/components/academics/shared";
import { useAcademicYear, useMay } from "@/components/academics/state";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { FilterBar, type FilterDef } from "@/components/ui/FilterBar";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { useHouses } from "@/hooks/academics";
import { useFormat } from "@/hooks/useFormat";
import { useUrlState } from "@/hooks/useUrlState";
import { standings } from "@/lib/academics/houses";
import { panelSwap } from "@/lib/motion";

type Entry = HouseBoard["ledger"][number];

function PointsTab({ data, house, term, event, onFilter }: { data: HouseBoard; house: string; term: string; event: string; onFilter: (patch: Partial<{ house: string; term: string; event: string }>) => void }) {
  const format = useFormat();
  const range = term === "" ? null : data.terms[Number(term)];
  // The standings follow the term and event filters; the house filter only narrows the list.
  const counted = data.ledger.filter((e) => (!range || (e.date >= range.start && e.date <= range.end)) && (!event || e.eventId === event));
  const totals = standings(data.houses.map((h) => h.id), counted);
  const rows = counted.filter((e) => !house || e.houseId === house);
  const linked = [...new Map(data.ledger.flatMap((e) => (e.eventId && e.eventTitle ? [[e.eventId, e.eventTitle] as const] : []))).entries()];

  const filters: FilterDef[] = [
    { key: "term", label: "Term", value: term, options: data.terms.map((t, i) => ({ value: String(i), label: t.name })), onChange: (v) => onFilter({ term: v }) },
    { key: "event", label: "Event", value: event, options: linked.map(([value, label]) => ({ value, label })), onChange: (v) => onFilter({ event: v }) },
    { key: "house", label: "House", value: house, options: data.houses.map((h) => ({ value: h.id, label: h.name })), onChange: (v) => onFilter({ house: v }) },
  ];

  const columns: DataTableColumn<Entry>[] = [
    { key: "date", header: "Date", sortValue: (e) => e.date, render: (e) => format.date(e.date) },
    { key: "house", header: "House", card: "title", sortValue: (e) => e.house, render: (e) => <span className="font-medium text-fg">{e.house}</span> },
    { key: "points", header: "Points", align: "right", sortValue: (e) => e.points, render: (e) => <span className={e.points < 0 ? "font-semibold tabular text-danger" : "font-semibold tabular text-success"}>{e.points > 0 ? "+" : "−"}{format.number(Math.abs(e.points))}</span> },
    { key: "reason", header: "Reason", card: "full", render: (e) => e.reason },
    { key: "event", header: "Event", render: (e) => e.eventTitle ?? "—", hideOnMobile: true, showFrom: 820 },
    { key: "by", header: "Awarded by", render: (e) => e.awardedBy, hideOnMobile: true, showFrom: 960 },
  ];

  return (
    <div className="space-y-4">
      <div className="grid items-start gap-4 xl:grid-cols-[20rem_minmax(0,1fr)]">
        <Card title="Standings" subtitle={range || event ? "For the term and event chosen" : "This year so far"} className="xl:sticky xl:top-4">
          <HouseLeaderboard houses={data.houses.map((h) => ({ id: h.id, name: h.name, colorToken: h.colorToken, points: totals.find((t) => t.houseId === h.id)?.points ?? 0 }))} onOpen={(id) => onFilter({ house: id === house ? "" : id })} />
        </Card>
        <Card title="Points Ledger" subtitle="Entries are never changed; corrections are added as new entries." bodyClassName="space-y-4">
          <FilterBar filters={filters} onClearAll={() => onFilter({ house: "", term: "", event: "" })} />
          <DataTable caption="House points ledger" columns={columns} rows={rows} rowKey={(e) => e.id} cardsOnPhone empty={{ title: "No points yet", description: "Award points to start the ledger." }} />
        </Card>
      </div>
    </div>
  );
}

function Kpis({ data, showMembers, canManage, onAssign, onPoints }: { data: HouseBoard; showMembers: boolean; canManage: boolean; onAssign: () => void; onPoints: () => void }) {
  const format = useFormat();
  const sorted = [...data.houses].sort((a, b) => b.points - a.points);
  const [first, second] = sorted;
  const members = data.houses.reduce((n, h) => n + h.members, 0);
  const total = members + data.unassigned.length;
  const awarded = data.ledger.filter((e) => e.points > 0).reduce((n, e) => n + e.points, 0);
  const last = data.ledger[0];
  return (
    <Stagger className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StaggerItem>
        <KpiCard highlighted label="Leading House" value={first?.name ?? "—"} footer={first ? (!second ? `${format.number(first.points)} points` : first.points === second.points ? `${format.number(first.points)} points · level with ${second.name}` : `${format.number(first.points)} points · ${format.number(first.points - second.points)} ahead of ${second.name}`) : undefined} />
      </StaggerItem>
      <StaggerItem>
        <KpiCard label="Students in Houses" value={showMembers ? members : "—"} footer={showMembers ? `of ${format.number(total)} students` : "Past year"} />
      </StaggerItem>
      <StaggerItem>
        <KpiCard
          label="Without a House"
          value={showMembers ? data.unassigned.length : "—"}
          tone={data.unassigned.length ? "warning" : undefined}
          footer={data.unassigned.length ? "Put them in a house" : "Everyone has a house"}
          arrow={canManage && data.unassigned.length ? { label: "Assign students to houses", onClick: onAssign } : undefined}
        />
      </StaggerItem>
      <StaggerItem>
        <KpiCard label="Points Awarded" value={awarded} footer={last ? `Last: ${last.points > 0 ? "+" : "−"}${format.number(Math.abs(last.points))} to ${last.house}, ${format.date(last.date, { style: "dayMonth" })}` : "None yet"} arrow={{ label: "Open the points ledger", onClick: onPoints }} />
      </StaggerItem>
    </Stagger>
  );
}

/** Academics › Houses. The tab is in ?tab=. */
export function HousesPage() {
  const navigate = useNavigate();
  const year = useAcademicYear();
  const may = useMay(year.readOnly);
  const canManage = may("academics.houses.manage");
  const [state, update] = useUrlState({ tab: "houses", house: "", term: "", event: "" });
  const query = useHouses(year.yearId);
  const [editing, setEditing] = useState<{ house: HouseView | null } | null>(null);
  const [dialog, setDialog] = useState<"auto" | "assign" | "award" | null>(null);
  const [awardTo, setAwardTo] = useState<string | undefined>();
  const award = (houseId?: string) => {
    setAwardTo(houseId);
    setDialog("award");
  };

  if (query.isError) return <ErrorState onRetry={() => void query.refetch()} />;
  const data = query.data;
  const any = !!data?.houses.length;
  const tab = state.tab === "points" ? "points" : "houses";
  // Cards stay in the school's own order; each shows its place in the standings.
  const ranked = (data?.houses ?? []).map((house, _, all) => ({ house, rank: 1 + all.filter((o) => o.points > house.points).length }));

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        breadcrumbs={[{ label: "Academics" }, { label: "Houses" }]}
        title="Houses"
        description={`School houses, their members and points${year.name ? ` in ${year.name}` : ""}.`}
        actions={
          <>
            <YearSelect year={year} />
            {canManage && any && (
              <>
                <Button variant="outline" size="lg" shape="pill" onClick={() => setDialog("auto")}>
                  <Wand2 aria-hidden /> Auto-assign
                </Button>
                <Button variant="outline" size="lg" shape="pill" onClick={() => setEditing({ house: null })} disabled={(data?.houses.length ?? 0) >= 5} title={(data?.houses.length ?? 0) >= 5 ? "A school can have up to 5 houses" : undefined}>
                  <Plus aria-hidden /> New House
                </Button>
                <Button size="lg" shape="pill" onClick={() => award()}>
                  <Plus aria-hidden /> Award Points
                </Button>
              </>
            )}
          </>
        }
      />
      <ReadOnlyNotice year={year} />

      {!data ? (
        <div className="space-y-6" aria-busy="true">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <KpiCardSkeleton key={i} />
            ))}
          </div>
          <Skeleton className="h-96 w-full rounded-card" />
        </div>
      ) : !any ? (
        <Card className="p-card">
          <EmptyState
            icon={Flag}
            title="No houses yet"
            description="Houses are optional. Add them to group students for sports and events."
            action={canManage ? <Button onClick={() => setEditing({ house: null })}>Add a house</Button> : undefined}
          />
        </Card>
      ) : (
        <>
          <Kpis data={data} showMembers={!year.readOnly} canManage={canManage} onAssign={() => setDialog("assign")} onPoints={() => update({ tab: "points" })} />
          <SegmentedControl
            options={[
              { value: "houses", label: "Houses", icon: Shield },
              { value: "points", label: "Points", icon: ListOrdered },
            ]}
            value={tab}
            onChange={(v) => update({ tab: v })}
            size="md"
            variant="surface"
            ariaLabel="House views"
          />
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={tab} variants={panelSwap} initial="hidden" animate="show" exit="exit">
              {tab === "houses" ? (
                <div className="space-y-4">
                  <Stagger className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    {ranked.map(({ house: h, rank }) => (
                      <StaggerItem key={h.id}>
                        <HouseCard
                          house={h}
                          rank={rank}
                          showMembers={!year.readOnly}
                          canManage={canManage}
                          onMembers={() => navigate(`/reports/run/house-members?houseId=${h.id}`)}
                          onPoints={() => update({ tab: "points", house: h.id })}
                          onEdit={() => setEditing({ house: h })}
                          onAward={() => award(h.id)}
                        />
                      </StaggerItem>
                    ))}
                  </Stagger>
                  <div className="grid items-start gap-4 lg:grid-cols-2">
                    <Card title="Standings" subtitle="This year so far. Choose a house to see its points.">
                      <HouseLeaderboard houses={data.houses} onOpen={(id) => update({ tab: "points", house: id })} />
                    </Card>
                    <RecentPoints data={data} onAll={() => update({ tab: "points" })} />
                  </div>
                </div>
              ) : (
                <PointsTab data={data} house={state.house} term={state.term} event={state.event} onFilter={update} />
              )}
            </motion.div>
          </AnimatePresence>
        </>
      )}

      <HouseDrawer open={!!editing} house={editing?.house ?? null} students={data?.students ?? []} onClose={() => setEditing(null)} />
      <AutoAssignDialog open={dialog === "auto"} houses={data?.houses ?? []} onClose={() => setDialog(null)} />
      <AssignDialog open={dialog === "assign"} houses={data?.houses ?? []} unassigned={data?.unassigned ?? []} onClose={() => setDialog(null)} />
      <AwardDialog houseId={awardTo} open={dialog === "award"} houses={data?.houses ?? []} events={data?.events ?? []} today={data?.today ?? ""} onClose={() => setDialog(null)} />
    </div>
  );
}
