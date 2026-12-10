import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Flag, Plus, Wand2 } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { HouseCard, HouseLeaderboard, type HouseBoard, type HouseView } from "@/components/academics/HouseCards";
import { AssignDialog, AutoAssignDialog, AwardDialog, HouseDrawer } from "@/components/academics/HouseDialogs";
import { ReadOnlyNotice, YearSelect } from "@/components/academics/shared";
import { useAcademicYear, useMay } from "@/components/academics/state";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { Card } from "@/components/ui/card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { FilterBar, type FilterDef } from "@/components/ui/FilterBar";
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
    { key: "event", header: "Event", render: (e) => e.eventTitle ?? "—", hideOnMobile: true },
    { key: "by", header: "Awarded by", render: (e) => e.awardedBy, hideOnMobile: true },
  ];

  return (
    <div className="space-y-4">
      <FilterBar filters={filters} onClearAll={() => onFilter({ house: "", term: "", event: "" })} />
      <Card title="Standings" subtitle={range || event ? "For the term and event chosen" : "This year so far"}>
        <HouseLeaderboard houses={data.houses.map((h) => ({ id: h.id, name: h.name, colorToken: h.colorToken, points: totals.find((t) => t.houseId === h.id)?.points ?? 0 }))} onOpen={(id) => onFilter({ house: id === house ? "" : id })} />
      </Card>
      <Card title="Points ledger" subtitle="Entries are never changed; corrections are added as new entries.">
        <DataTable caption="House points ledger" columns={columns} rows={rows} rowKey={(e) => e.id} cardsOnPhone empty={{ title: "No points yet", description: "Award points to start the ledger." }} />
      </Card>
    </div>
  );
}

/** Academics › Houses. The tab is in ?tab=. */
export function HousesPage() {
  const format = useFormat();
  const navigate = useNavigate();
  const year = useAcademicYear();
  const may = useMay(year.readOnly);
  const canManage = may("academics.houses.manage");
  const [state, update] = useUrlState({ tab: "houses", house: "", term: "", event: "" });
  const query = useHouses(year.yearId);
  const [editing, setEditing] = useState<{ house: HouseView | null } | null>(null);
  const [dialog, setDialog] = useState<"auto" | "assign" | "award" | null>(null);

  if (query.isError) return <ErrorState onRetry={() => void query.refetch()} />;
  const data = query.data;
  const any = !!data?.houses.length;
  const tab = state.tab === "points" ? "points" : "houses";

  return (
    <div className="space-y-5">
      <PageHeader
        title="Houses"
        description={`School houses, their members and points${year.name ? `, ${year.name}` : ""}.`}
        actions={
          <>
            <YearSelect year={year} />
            {canManage && any && (
              <>
                <Button variant="outline" onClick={() => setDialog("auto")}>
                  <Wand2 aria-hidden /> Auto-assign students
                </Button>
                <Button variant="outline" onClick={() => setEditing({ house: null })} disabled={(data?.houses.length ?? 0) >= 5}>
                  <Plus aria-hidden /> House
                </Button>
                <Button onClick={() => setDialog("award")}>
                  <Plus aria-hidden /> Award points
                </Button>
              </>
            )}
          </>
        }
      />
      <ReadOnlyNotice year={year} />

      {!data ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-busy="true">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-72 w-full rounded-card" />
          ))}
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
          <SegmentedControl
            options={[
              { value: "houses", label: "Houses" },
              { value: "points", label: "Points" },
            ]}
            value={tab}
            onChange={(v) => update({ tab: v })}
            variant="pills"
            size="lg"
            ariaLabel="House views"
          />
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={tab} variants={panelSwap} initial="hidden" animate="show" exit="exit">
              {tab === "houses" ? (
                <div className="space-y-4">
                  {data.unassigned.length > 0 && (
                    <Callout
                      tone="warning"
                      title={`${format.number(data.unassigned.length)} ${data.unassigned.length === 1 ? "student has" : "students have"} no house`}
                      actions={
                        canManage ? (
                          <Button size="sm" variant="outline" onClick={() => setDialog("assign")}>
                            Assign
                          </Button>
                        ) : undefined
                      }
                    />
                  )}
                  <Stagger className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    {data.houses.map((h) => (
                      <StaggerItem key={h.id}>
                        <HouseCard house={h} showMembers={!year.readOnly} canManage={canManage} onMembers={() => navigate(`/reports/run/house-members?houseId=${h.id}`)} onPoints={() => update({ tab: "points", house: h.id })} onEdit={() => setEditing({ house: h })} />
                      </StaggerItem>
                    ))}
                  </Stagger>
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
      <AwardDialog open={dialog === "award"} houses={data?.houses ?? []} events={data?.events ?? []} today={data?.today ?? ""} onClose={() => setDialog(null)} />
    </div>
  );
}
