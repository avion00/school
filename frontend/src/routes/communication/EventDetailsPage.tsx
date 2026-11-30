import { useState } from "react";
import { useParams } from "react-router-dom";
import { BellRing, CalendarClock, CalendarDays, CheckCircle2, CheckSquare, Clock, FileSignature, Pencil, Plus, Send, Settings2, Share2, Users } from "lucide-react";
import { toast } from "sonner";

import { EventDialog } from "@/components/communication/calendar/EventDialogs";
import { CommPage } from "@/components/communication/CommPage";
import { EVENT_CATEGORY, clock, dayDate, fmtCount, shortDate } from "@/components/communication/meta";
import { RingChart } from "@/components/charts/RingChart";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { AutoChip } from "@/components/ui/AutoChip";
import { AvatarGroup } from "@/components/ui/avatar-group";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Dropdown } from "@/components/ui/Dropdown";
import { Input } from "@/components/ui/input";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { useAddChecklistItem, useEvent, useEventEffects, useRemindEvent, useToggleChecklist, useUnsignedConsent } from "@/hooks/communication/useCommunication";
import { buildIcs, downloadIcs } from "@/lib/communication/ics";
import { cn } from "@/lib/utils";
import type { EventDetails } from "@/services/calendarService";

/** Communication › Calendar › Event: RSVP, consent, reminders, schedule, checklist and what it changes elsewhere. */
export function EventDetailsPage() {
  const { id = "" } = useParams();
  const query = useEvent(id);
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const remind = useRemindEvent();

  if (query.isPending) return <PageSkeleton variant="detail" />;

  return (
    <AsyncContent query={query} skeleton={<PageSkeleton variant="detail" />} frame={(n) => <Card className="p-card">{n}</Card>} empty={{ title: "Event not found", icon: CalendarDays }}>
      {(e) => {
        const share = () => {
          void navigator.clipboard?.writeText(window.location.href).then(
            () => toast.success("Link copied."),
            () => toast.error("Couldn't copy the link."),
          );
        };
        return (
          <CommPage
            crumbs={[{ label: "Calendar", to: "/communication/calendar" }, { label: e.title }]}
            title={e.title}
            description={`${dayDate(e.start)}${e.end !== e.start ? ` – ${dayDate(e.end)}` : ""}${e.startTime ? ` · ${clock(`0000-00-00T${e.startTime}`)}${e.endTime ? ` – ${clock(`0000-00-00T${e.endTime}`)}` : ""}` : ""}${e.location ? ` · ${e.location}` : ""}`}
            actions={
              <>
                <Button permission="communication.edit" variant="outline-primary" shape="pill" size="lg" onClick={() => setEditing(true)}>
                  <Pencil aria-hidden />
                  Edit
                </Button>
                <Dropdown
                  label="Share"
                  onSelect={(v) => {
                    if (v === "link") share();
                    else {
                      downloadIcs(`${e.id}.ics`, buildIcs([e]));
                      toast.success("Calendar file downloaded.");
                    }
                  }}
                  items={[
                    { value: "link", label: "Copy link" },
                    { value: "ics", label: "Add to calendar (.ics)" },
                  ]}
                  trigger={
                    <Button variant="outline-primary" shape="pill" size="lg">
                      <Share2 aria-hidden />
                      Share
                    </Button>
                  }
                />
                <Button permission="communication.create" shape="pill" size="lg" onClick={() => setConfirm(true)} disabled={e.status === "past"}>
                  <Send aria-hidden />
                  Send Reminder
                </Button>
              </>
            }
          >
            <Stagger className="space-y-grid">
              <StaggerItem>
                <EventHero e={e} />
              </StaggerItem>
              <div className="grid gap-grid md:grid-cols-2 xl:grid-cols-3">
                <StaggerItem>
                  <RsvpCard e={e} />
                </StaggerItem>
                <StaggerItem>
                  <ConsentCard e={e} />
                </StaggerItem>
                <StaggerItem className="md:col-span-2 xl:col-span-1">
                  <RemindersCard e={e} />
                </StaggerItem>
              </div>
              <div className="grid gap-grid lg:grid-cols-dash-3-2">
                <StaggerItem>
                  <ChecklistCard e={e} />
                </StaggerItem>
                <StaggerItem>
                  <ScheduleCard e={e} />
                </StaggerItem>
              </div>
              <StaggerItem>
                <EffectsStrip id={e.id} />
              </StaggerItem>
            </Stagger>
            <EventDialog open={editing} onOpenChange={setEditing} event={e} />
            <ConfirmDialog
              open={confirm}
              onOpenChange={setConfirm}
              icon={BellRing}
              title="Send a reminder now?"
              description={`Goes to ${e.audience.label} by app and SMS.`}
              confirmLabel="Send reminder"
              loading={remind.isPending}
              onConfirm={() =>
                remind.mutate(
                  { id: e.id },
                  {
                    onSuccess: (r) => {
                      setConfirm(false);
                      toast.success(`Reminder sent to ${fmtCount(r.recipients)} people.`);
                    },
                  },
                )
              }
            />
          </CommPage>
        );
      }}
    </AsyncContent>
  );
}

/* ── Hero ─────────────────────────────────────────────────────────────── */

function EventHero({ e }: { e: EventDetails }) {
  const c = EVENT_CATEGORY[e.category];
  const Icon = c.icon;
  return (
    <Card className="relative overflow-hidden p-0">
      <div className={cn("relative flex min-h-[9.5rem] flex-wrap items-end gap-4 p-card", c.soft)}>
        <HeroScene className={cn("pointer-events-none absolute inset-y-0 right-0 hidden h-full w-3/5 md:block", c.text)} />
        <div className="relative flex flex-wrap items-center gap-2">
          <StatusChip tone={c.tone} size="md" appearance="outline">
            <Icon className="h-3.5 w-3.5" aria-hidden />
            {c.label}
          </StatusChip>
          <StatusChip tone="neutral" size="md" appearance="outline">
            <Users className="h-3.5 w-3.5" aria-hidden />
            {e.audience.label}
          </StatusChip>
        </div>
        <div className="relative flex basis-full flex-wrap items-center gap-4">
          <span className="flex items-center gap-3 rounded-tile bg-surface/80 px-3 py-2">
            <PersonAvatar name={e.organiserName} size="md" />
            <span className="text-sm">
              <span className="block text-fg-muted">Organised by</span>
              <span className="block font-semibold text-fg">{e.organiserName}</span>
            </span>
          </span>
          <StatusChip tone={e.status === "past" ? "neutral" : "brand"} size="md" appearance="outline">
            <CalendarClock className="h-3.5 w-3.5" aria-hidden />
            {e.status === "past" ? "Finished" : e.status === "today" ? "Today" : `Upcoming · ${e.daysLeft} days`}
          </StatusChip>
          {e.bsLabel && <span className="text-sm text-fg-muted">{e.bsLabel} (BS)</span>}
        </div>
      </div>
    </Card>
  );
}

/** Decorative scene in the category colour (ground, stands, flags, trees). */
function HeroScene({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 600 160" preserveAspectRatio="xMaxYMax slice" aria-hidden className={className}>
      <rect x="0" y="128" width="600" height="32" className="fill-current opacity-20" />
      <path d="M180 128 L560 60 L600 60 L600 128 Z" className="fill-current opacity-15" />
      {Array.from({ length: 7 }, (_, i) => (
        <path key={i} d={`M${220 + i * 52} ${121 - i * 9} L${600} ${70 + i * 8}`} className="stroke-current opacity-20" strokeWidth="2" />
      ))}
      {[300, 380, 460, 540].map((x, i) => (
        <g key={x}>
          <line x1={x} y1={70 - i * 6} x2={x} y2={30 - i * 6} className="stroke-current opacity-50" strokeWidth="2" />
          <path d={`M${x} ${30 - i * 6} l24 6 l-24 6 Z`} className={["fill-success", "fill-danger", "fill-warning", "fill-info"][i]} />
        </g>
      ))}
      <rect x="260" y="40" width="34" height="18" rx="3" className="fill-current opacity-40" />
      <line x1="277" y1="58" x2="277" y2="110" className="stroke-current opacity-40" strokeWidth="3" />
      {[130, 170, 560].map((x) => (
        <g key={x}>
          <rect x={x - 3} y="110" width="6" height="18" className="fill-current opacity-40" />
          <circle cx={x} cy="100" r="18" className="fill-success opacity-60" />
        </g>
      ))}
    </svg>
  );
}

/* ── RSVP / consent / reminders ───────────────────────────────────────── */

function RsvpCard({ e }: { e: EventDetails }) {
  const remind = useRemindEvent();
  const r = e.rsvp;
  if (!r) {
    return (
      <Card title="RSVP" icon={Users} className="h-full">
        <p className="py-6 text-center text-sm text-fg-muted">RSVP is off for this event. Turn it on in Edit.</p>
      </Card>
    );
  }
  const total = r.going + r.notGoing + r.noReply || 1;
  const responded = Math.round(((r.going + r.notGoing) / total) * 100);
  return (
    <Card title="RSVP" icon={Users} className="h-full">
      <div className="flex flex-wrap items-center gap-6">
        <div className="relative">
          <RingChart value={responded} label={`${responded}% responded`} size="lg" showValue thickness={8} />
          <span className="sr-only">responded</span>
        </div>
        <dl className="min-w-[10rem] flex-1 space-y-2 text-sm">
          {(
            [
              ["Going", r.going, "bg-primary"],
              ["Not going", r.notGoing, "bg-fg/20"],
              ["No reply", r.noReply, "bg-hatch"],
            ] as const
          ).map(([label, value, dot]) => (
            <div key={label} className="flex items-center justify-between gap-3">
              <dt className="flex items-center gap-2">
                <span className={cn("h-3 w-3 rounded-pill", dot)} aria-hidden />
                {label}
              </dt>
              <dd className="font-semibold tabular">{fmtCount(value)}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button permission="communication.create"
          shape="pill"
          size="sm"
          disabled={!r.noReply || e.status === "past"}
          loading={remind.isPending}
          onClick={() => remind.mutate({ id: e.id, nonResponders: true }, { onSuccess: (x) => toast.success(`Reminder sent to ${fmtCount(x.recipients)} who haven't replied.`) })}
        >
          <BellRing aria-hidden />
          Remind non-responders
        </Button>
        <AutoChip rule="3 days before" />
      </div>
    </Card>
  );
}

function ConsentCard({ e }: { e: EventDetails }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const unsigned = useUnsignedConsent(open ? e.id : null);
  const c = e.consent;
  if (!c || !c.total) {
    return (
      <Card title="Consent Slips" icon={FileSignature} className="h-full">
        <p className="py-6 text-center text-sm text-fg-muted">{c ? "Consent slips go out with the next reminder." : "No consent slips for this event."}</p>
      </Card>
    );
  }
  const pct = Math.round((c.signed / c.total) * 100);
  return (
    <Card title="Consent Slips" icon={FileSignature} className="h-full">
      <p className="text-3xl font-semibold tabular text-fg">
        {fmtCount(c.signed)} / {fmtCount(c.total)}
      </p>
      <p className="text-sm text-fg-muted">signed digitally</p>
      <ProgressBar value={pct} label={`${pct}% signed`} size="md" className="mt-3" />
      <p className="mt-4 text-xs font-medium text-fg-muted">By class</p>
      <ul className="mt-2 space-y-2">
        {c.byGroup.map((g) => (
          <li key={g.label} className="grid grid-cols-[3rem_minmax(0,1fr)_3rem] items-center gap-3 text-sm">
            <span>{g.label}</span>
            <ProgressBar value={g.pct} label={`Classes ${g.label}: ${g.pct}% signed`} size="sm" tone="brand-light" />
            <span className="text-right tabular">{g.pct}%</span>
          </li>
        ))}
      </ul>
      <Button variant="outline-primary" shape="pill" size="sm" className="mx-auto mt-4 flex" onClick={() => setOpen(true)}>
        View unsigned
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Unsigned consent slips</DialogTitle>
            <DialogDescription>{fmtCount(c.total - c.signed)} students. Remind their parents with “Remind non-responders”.</DialogDescription>
          </DialogHeader>
          <Input value={search} onChange={(x) => setSearch(x.target.value)} placeholder="Search a student…" aria-label="Search unsigned students" />
          <AsyncContent query={unsigned} compact skeleton={<p className="text-sm text-fg-muted">Loading…</p>}>
            {(u) => (
              <ul className="max-h-80 divide-y divide-border overflow-y-auto">
                {u.students
                  .filter((s) => !search || s.name.toLowerCase().includes(search.toLowerCase()))
                  .map((s) => (
                    <li key={s.id} className="flex items-center gap-3 py-2 text-sm">
                      <PersonAvatar name={s.name} size="sm" />
                      <span className="flex-1">{s.name}</span>
                      <StatusChip tone="neutral">{s.classLabel}</StatusChip>
                    </li>
                  ))}
                {u.total > u.students.length && <li className="py-2 text-center text-xs text-fg-muted">and {fmtCount(u.total - u.students.length)} more</li>}
              </ul>
            )}
          </AsyncContent>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function RemindersCard({ e }: { e: EventDetails }) {
  const list = [...e.reminders].sort((a, b) => a.at.localeCompare(b.at));
  return (
    <Card
      title="Reminders"
      icon={BellRing}
      className="h-full"
      actions={
        <StatusChip tone="success" size="md">
          <Settings2 className="h-3.5 w-3.5" aria-hidden />
          Auto
        </StatusChip>
      }
    >
      {!list.length ? (
        <p className="py-6 text-center text-sm text-fg-muted">The “Event in 1 day” automation reminds the audience at 9:00 AM the day before.</p>
      ) : (
        <ol className="relative space-y-4 pl-6 before:absolute before:bottom-2 before:left-[0.6rem] before:top-2 before:w-px before:bg-border">
          {list.map((r) => {
            const sent = r.status === "sent";
            return (
              <li key={r.id} className="relative">
                <span className={cn("absolute -left-6 top-0.5 grid h-5 w-5 place-items-center rounded-pill", sent ? "bg-success text-primary-foreground" : "bg-surface text-info ring-2 ring-info/40")}>
                  {sent ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> : <Clock className="h-3 w-3" aria-hidden />}
                </span>
                <p className="text-sm font-medium text-fg">{r.label}</p>
                <p className="text-xs text-fg-muted">
                  {shortDate(r.at)}
                  {r.at.slice(11, 16) !== "00:00" && ` · ${clock(r.at)}`} · {sent ? "sent" : "scheduled"}
                </p>
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}

/* ── Schedule / checklist / effects ───────────────────────────────────── */

function ScheduleCard({ e }: { e: EventDetails }) {
  return (
    <Card title="Schedule" icon={CalendarDays} className="h-full">
      {!e.schedule.length ? (
        <p className="py-6 text-center text-sm text-fg-muted">
          {e.startTime ? `${clock(`0000-00-00T${e.startTime}`)}${e.endTime ? ` – ${clock(`0000-00-00T${e.endTime}`)}` : ""}` : "All day"} · {e.location || "Location to be announced"}
        </p>
      ) : (
        <ol className="space-y-2.5">
          {e.schedule.map((s) => (
            <li key={s.time} className={cn("grid grid-cols-[1rem_5.5rem_minmax(0,1fr)] items-center gap-2 text-sm", s.muted ? "text-fg-muted" : "text-fg")}>
              <span className={cn("h-2 w-2 rounded-pill", s.muted ? "bg-fg/20" : "bg-primary")} aria-hidden />
              <span className="tabular">{clock(`0000-00-00T${s.time}`)}</span>
              <span>{s.title}</span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

function ChecklistCard({ e }: { e: EventDetails }) {
  const toggle = useToggleChecklist();
  const add = useAddChecklistItem();
  const [label, setLabel] = useState("");
  return (
    <Card title="Checklist & Volunteers" icon={CheckSquare} className="h-full">
      <ul className="space-y-2.5">
        {e.checklist.map((c) => (
          <li key={c.id}>
            <label className="flex items-center gap-3 text-sm text-fg">
              <Checkbox checked={c.done} onCheckedChange={(v) => toggle.mutate({ eventId: e.id, itemId: c.id, done: v === true })} />
              <span className={cn("flex-1", c.done && "text-fg-muted line-through")}>{c.label}</span>
              {c.assigneeName && <span className="text-xs text-fg-muted">{c.assigneeName}</span>}
            </label>
          </li>
        ))}
      </ul>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(x) => {
          x.preventDefault();
          if (!label.trim()) return;
          add.mutate({ eventId: e.id, label }, { onSuccess: () => setLabel("") });
        }}
      >
        <Input value={label} onChange={(x) => setLabel(x.target.value)} placeholder="Add a task…" aria-label="New checklist task" />
        <Button permission="communication.edit" type="submit" variant="outline-primary" shape="pill" loading={add.isPending}>
          <Plus aria-hidden />
          Add
        </Button>
      </form>
      <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-border pt-4">
        {e.volunteers.count ? (
          <>
            <AvatarGroup items={e.volunteers.names.map((name, i) => ({ id: i, name }))} maxVisible={4} size="sm" />
            <span className="text-sm text-fg">Parent volunteers: {fmtCount(e.volunteers.count)} signed up</span>
          </>
        ) : (
          <span className="text-sm text-fg-muted">No parent volunteers yet.</span>
        )}
      </div>
    </Card>
  );
}

function EffectsStrip({ id }: { id: string }) {
  const query = useEventEffects(id);
  return (
    <Card className="flex flex-wrap items-center gap-x-5 gap-y-2 p-4">
      <span className="flex items-center gap-2 text-sm font-semibold text-fg">
        <Settings2 className="h-4 w-4" aria-hidden />
        Effects on Other Modules
      </span>
      <AsyncContent query={query} compact skeleton={<span className="text-sm text-fg-muted">Checking…</span>} empty={{ title: "This event doesn't change other modules" }}>
        {(list) => (
          <ul className="flex flex-1 flex-wrap items-center gap-x-5 gap-y-2">
            {list.map((x) => (
              <li key={x.module} className="flex items-center gap-1.5 text-sm text-fg">
                {x.applied ? <CheckCircle2 className="h-4 w-4 text-success" aria-hidden /> : <Clock className="h-4 w-4 text-warning" aria-hidden />}
                {x.text}
                <span className="sr-only">{x.applied ? "(applied)" : "(pending)"}</span>
              </li>
            ))}
          </ul>
        )}
      </AsyncContent>
      <AutoChip />
    </Card>
  );
}

