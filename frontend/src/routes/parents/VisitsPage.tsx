import { useState } from "react";
import { BadgeCheck, CalendarCog, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/PageHeader";
import { AppointmentDrawer } from "@/components/parents/visits/AppointmentDrawer";
import { AppointmentWeekGrid } from "@/components/parents/visits/AppointmentWeekGrid";
import { AvailabilityPanel } from "@/components/parents/visits/AvailabilityPanel";
import { BookAppointmentDialog, SlotDialog } from "@/components/parents/visits/VisitDialogs";
import { NewVisitorDialog, VisitorLogPanel } from "@/components/parents/visits/VisitorLogPanel";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { useToolWrite, useVisits } from "@/hooks/parents/useParentTools";
import { useFormat } from "@/hooks/useFormat";
import { useUrlState } from "@/hooks/useUrlState";
import { parentToolsService, ROLE_LABEL, weekStartOf, type AppointmentRow } from "@/services/parentToolsService";
import { ACCESS_TODAY } from "@/services/accessSession";

const DEFAULTS = { tab: "appointments", week: "", staff: "", role: "", a: "" };
const TABS = [
  { value: "appointments", label: "Appointments" },
  { value: "visitors", label: "Visitor Log" },
  { value: "availability", label: "Availability" },
];

const shiftWeek = (week: string, n: number) => {
  const d = new Date(`${week}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n * 7);
  return d.toISOString().slice(0, 10);
};

type Slotting = { mode: "confirm" | "suggest" | "move"; a: { id: string; withStaffId: string | null; start: string; end: string; parentName: string } } | null;

/** Parents › Visits & Appointments: book time with staff, handle requests, keep a log of who came in. */
export function VisitsPage() {
  const format = useFormat();
  const [state, update] = useUrlState(DEFAULTS);
  const thisWeek = weekStartOf(ACCESS_TODAY);
  const week = state.week || thisWeek;
  const visits = useVisits(week, state.staff, state.role);
  const [booking, setBooking] = useState(false);
  const [visitor, setVisitor] = useState(false);
  const [slotting, setSlotting] = useState<Slotting>(null);
  const move = useToolWrite(({ id, start, end }: { id: string; start: string; end: string }) => parentToolsService.reschedule(id, start, end));
  const decline = useToolWrite(({ id }: { id: string }) => parentToolsService.decline(id, "The requested time isn't available. The office will call you to fix another time."));
  const confirm = useToolWrite(({ id }: { id: string }) => parentToolsService.confirm(id));

  const v = visits.data;
  const staff = v?.staff ?? [];
  const today = v?.today ?? ACCESS_TODAY;
  const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : "Couldn't save.");
  const slotOf = (a: AppointmentRow) => ({ id: a.id, withStaffId: a.withStaffId, start: a.start, end: a.end, parentName: a.parent.name });

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        title="Visits & Appointments"
        description="Book time with the principal or office and keep a record of every visit."
        actions={
          <>
            <Button variant="outline" size="lg" shape="pill" onClick={() => update({ tab: "availability" })}>
              <CalendarCog aria-hidden />
              Staff Availability
            </Button>
            <Button variant="outline" size="lg" shape="pill" onClick={() => setVisitor(true)}>
              <BadgeCheck aria-hidden />
              Visitor Pass
            </Button>
            <Button size="lg" shape="pill" onClick={() => setBooking(true)}>
              <Plus aria-hidden />
              Book Appointment
            </Button>
          </>
        }
      />

      <Stagger className="space-y-grid">
        <AsyncContent query={visits} skeleton={<div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <KpiCardSkeleton key={i} />)}</div>} frame={(n) => <Card className="p-card">{n}</Card>}>
          {(d) => (
            <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
              <StaggerItem>
                <KpiCard highlighted label="Today" value={d.kpis.today} format={format.number} footer={<p className="text-body text-primary-foreground/80">appointments booked</p>} />
              </StaggerItem>
              <StaggerItem>
                <KpiCard label="This week" value={d.kpis.week} format={format.number} footer={<p className="text-body text-fg-muted">{format.date(d.days[0], { style: "dayMonth" })} – {format.date(d.days[5], { style: "dayMonth" })}</p>} />
              </StaggerItem>
              <StaggerItem>
                <KpiCard label="Requests waiting" value={d.kpis.requests} format={format.number} tone={d.kpis.requests ? "warning" : "default"} footer={<p className="text-body text-fg-muted">from the parent app</p>} />
              </StaggerItem>
              <StaggerItem>
                <KpiCard label="No-shows this month" value={d.kpis.noShows} format={format.number} footer={<p className="text-body text-fg-muted">parents who didn't come</p>} />
              </StaggerItem>
            </div>
          )}
        </AsyncContent>

        <SegmentedControl options={TABS} value={state.tab} onChange={(tab) => update({ tab })} ariaLabel="Visits sections" semantics="tabs" variant="pills" />

        {state.tab === "appointments" && (
          <div className="grid gap-grid min-[1600px]:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <Card
              title="This week"
              wrapHeader
              actions={
                <div className="flex flex-wrap items-center gap-2">
                  <PremiumSelect
                    aria-label="Filter by role"
                    size="pill"
                    value={state.role}
                    onChange={(role) => update({ role, staff: "" })}
                    options={[{ value: "", label: "Everyone" }, ...Object.entries(ROLE_LABEL).map(([value, label]) => ({ value, label }))]}
                  />
                  <PremiumSelect
                    aria-label="Filter by person"
                    size="pill"
                    value={state.staff}
                    onChange={(s) => update({ staff: s })}
                    options={[{ value: "", label: "All staff" }, ...staff.filter((s) => !state.role || s.role === state.role).map((s) => ({ value: s.staffId, label: s.name }))]}
                  />
                  <div className="flex items-center gap-1">
                    <Button size="icon" variant="ghost" shape="pill" aria-label="Previous week" onClick={() => update({ week: shiftWeek(week, -1) })}>
                      <ChevronLeft aria-hidden />
                    </Button>
                    <Button size="sm" variant="ghost" shape="pill" disabled={week === thisWeek} onClick={() => update({ week: "" })}>
                      This week
                    </Button>
                    <Button size="icon" variant="ghost" shape="pill" aria-label="Next week" onClick={() => update({ week: shiftWeek(week, 1) })}>
                      <ChevronRight aria-hidden />
                    </Button>
                  </div>
                </div>
              }
            >
              <AsyncContent query={visits} compact skeleton={<Skeleton className="h-[30rem] rounded-control" />}>
                {(d) => (
                  <AppointmentWeekGrid
                    days={d.days}
                    today={d.today}
                    now={d.now}
                    appointments={d.appointments}
                    onOpen={(a) => update({ a })}
                    onMove={(id, start, end) => move.mutate({ id, start, end }, { onSuccess: () => toast.success("Moved. The parent has been told the new time."), onError: fail })}
                  />
                )}
              </AsyncContent>
            </Card>

            <Card title="Requests" subtitle="Asked for from the parent app">
              <AsyncContent
                query={visits}
                compact
                skeleton={<div className="space-y-2">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-24 rounded-control" />)}</div>}
                isEmpty={(d) => !d || !d.requests.length}
                empty={{ title: "No requests waiting", description: "When a parent asks for a meeting in the app, it shows here." }}
              >
                {(d) => (
                  <ul className="grid gap-3 md:grid-cols-2 min-[1600px]:grid-cols-1">
                    {d.requests.map((r) => (
                      <li key={r.id} className="flex flex-col justify-between gap-3 rounded-control border border-border p-3">
                        <div className="flex items-start gap-3">
                          <PersonAvatar name={r.parent.name} src={r.parent.photo ?? undefined} size="sm" />
                          <div className="min-w-0 flex-1">
                            <button type="button" onClick={() => update({ a: r.id })} className="block truncate text-left text-sm font-medium text-fg hover:text-primary hover:underline">
                              {r.parent.name}
                            </button>
                            <p className="truncate text-xs text-fg-muted">
                              {r.parent.children.map((c) => `${c.firstName} · ${c.label}`).join(", ")}
                            </p>
                            <p className="mt-1 text-sm text-fg">{r.purpose}</p>
                            <p className="text-xs text-fg-muted">
                              Wants {ROLE_LABEL[r.role].toLowerCase()} · {format.date(r.start.slice(0, 10), { style: "weekdayDate" })} at {format.time(`${r.start}:00`)}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" shape="pill" disabled={confirm.isPending} onClick={() => (r.withStaffId ? confirm.mutate({ id: r.id }, { onSuccess: () => toast.success(`Confirmed for ${r.parent.name}.`), onError: () => setSlotting({ mode: "confirm", a: slotOf(r) }) }) : setSlotting({ mode: "confirm", a: slotOf(r) }))}>
                            Confirm
                          </Button>
                          <Button size="sm" variant="outline" shape="pill" onClick={() => setSlotting({ mode: "suggest", a: slotOf(r) })}>
                            Suggest another time
                          </Button>
                          <Button size="sm" variant="ghost" shape="pill" className="text-danger" disabled={decline.isPending} onClick={() => decline.mutate({ id: r.id }, { onSuccess: () => toast.success("Declined. The parent has been told."), onError: fail })}>
                            Decline
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </AsyncContent>
            </Card>
          </div>
        )}

        {state.tab === "visitors" && <VisitorLogPanel today={today} onNew={() => setVisitor(true)} />}
        {state.tab === "availability" && (v ? <AvailabilityPanel staff={staff} today={today} /> : <Skeleton className="h-96 rounded-card" />)}
      </Stagger>

      <AppointmentDrawer id={state.a || null} onClose={() => update({ a: "" })} onMove={(a) => setSlotting({ mode: "move", a })} />
      <BookAppointmentDialog open={booking} onClose={() => setBooking(false)} staff={staff} today={today} slotMinutes={(id) => staff.find((s) => s.staffId === id)?.slotMinutes ?? 30} />
      <SlotDialog open={Boolean(slotting)} onClose={() => setSlotting(null)} mode={slotting?.mode ?? "confirm"} appointment={slotting?.a ?? null} staff={staff} today={today} />
      <NewVisitorDialog open={visitor} onClose={() => setVisitor(false)} hosts={[...new Set(staff.map((s) => s.name))]} />
    </div>
  );
}
