import { useState } from "react";
import { Plus, Send } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { commPaths } from "@/components/communication/meta";
import { PageHeader } from "@/components/layout/PageHeader";
import { AddShiftDialog, MatchDialog, ShiftsPanel, SkillsPanel, VolunteersTable } from "@/components/parents/volunteers/VolunteerPanels";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { useVolunteers } from "@/hooks/parents/useParentTools";
import { useFormat } from "@/hooks/useFormat";
import { useUrlState } from "@/hooks/useUrlState";

const TABS = [
  { value: "volunteers", label: "Volunteers" },
  { value: "shifts", label: "Shifts" },
  { value: "skills", label: "Skills" },
];

/** Parents › Volunteers & Skills: who helps, at which events, and what they can do. */
export function VolunteersPage() {
  const format = useFormat();
  const navigate = useNavigate();
  const [state, update] = useUrlState({ tab: "volunteers" });
  const q = useVolunteers();
  const [adding, setAdding] = useState(false);
  const [matching, setMatching] = useState<string[] | null>(null);

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        title="Volunteers & Skills"
        description="Parents who help — and the skills they bring."
        actions={
          <>
            <Button
              variant="outline"
              size="lg"
              shape="pill"
              permission="communication.create"
              onClick={() => navigate(commPaths.compose({ to: "all-parents", title: "Help at school this year", body: "We're looking for parents to help at school events — reading, sports day, trips and more. Tell us your skills and when you're free in the parent app." }))}
            >
              <Send aria-hidden />
              Invite Volunteers
            </Button>
            <Button size="lg" shape="pill" onClick={() => setAdding(true)}>
              <Plus aria-hidden />
              Add Volunteer Shift
            </Button>
          </>
        }
      />

      <Stagger className="space-y-grid">
        <AsyncContent query={q} skeleton={<div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <KpiCardSkeleton key={i} />)}</div>} frame={(n) => <Card className="p-card">{n}</Card>}>
          {(d) => (
            <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
              <StaggerItem>
                <KpiCard highlighted label="Volunteers" value={d.kpis.volunteers} format={format.number} footer={<p className="text-body text-primary-foreground/80">parents who've signed up</p>} />
              </StaggerItem>
              <StaggerItem>
                <KpiCard label="Hours this year" value={d.kpis.hours} format={format.number} footer={<p className="text-body text-fg-muted">given to the school in {d.year}</p>} />
              </StaggerItem>
              <StaggerItem>
                <KpiCard label="Open shifts" value={d.kpis.openShifts} format={format.number} tone={d.kpis.openShifts ? "warning" : "default"} footer={<button type="button" onClick={() => update({ tab: "shifts" })} className="text-body text-fg-muted hover:text-primary hover:underline">still need people</button>} />
              </StaggerItem>
              <StaggerItem>
                <KpiCard label="Skills listed" value={d.kpis.skills} format={format.number} footer={<button type="button" onClick={() => update({ tab: "skills" })} className="text-body text-fg-muted hover:text-primary hover:underline">see who offers what</button>} />
              </StaggerItem>
            </div>
          )}
        </AsyncContent>

        <SegmentedControl options={TABS} value={state.tab} onChange={(tab) => update({ tab })} ariaLabel="Volunteer sections" semantics="tabs" variant="pills" />

        {q.data ? (
          state.tab === "shifts" ? (
            <ShiftsPanel data={q.data} onMatch={setMatching} />
          ) : state.tab === "skills" ? (
            <SkillsPanel data={q.data} />
          ) : (
            <VolunteersTable data={q.data} />
          )
        ) : (
          <Skeleton className="h-[32rem] rounded-card" />
        )}
      </Stagger>

      <AddShiftDialog open={adding} onClose={() => setAdding(false)} data={q.data ?? undefined} />
      <MatchDialog shiftIds={matching} onClose={() => setMatching(null)} />
    </div>
  );
}
