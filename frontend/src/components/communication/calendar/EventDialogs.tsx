import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarCheck, CalendarDays, Check, Clock, Copy, Download, FileSignature, Link2, MapPin, Megaphone, Users, type LucideIcon } from "lucide-react";
import { toast } from "sonner";

import { AudienceField } from "@/components/communication/compose/AudienceField";
import { labelOfRules } from "@/components/communication/compose/audienceOptions";
import { EVENT_CATEGORY, commPaths } from "@/components/communication/meta";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/DateInput";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { TimeSelect } from "@/components/ui/TimeSelect";
import { useCreateEvent, useSendEstimate, useUpdateEvent } from "@/hooks/communication/useCommunication";
import { downloadIcs } from "@/lib/communication/ics";
import { formatDateRange, formatTimeRange } from "@/lib/format";
import { cn } from "@/lib/utils";
import { calendarService, type EventDetails } from "@/services/calendarService";
import type { AudienceRule, EventCategory } from "@/types/communication";
import { emailDomain, schoolSlug } from "@/services/branding";
import { useSchoolSetting } from "@/hooks/settings/useSettings";

const CATEGORIES = (Object.keys(EVENT_CATEGORY) as EventCategory[]).filter((c) => c !== "holiday");

/** Create or edit an event (holidays are added on the Holidays page). */
export function EventDialog({ open, onOpenChange, date, event }: { open: boolean; onOpenChange: (open: boolean) => void; date?: string; event?: EventDetails | null }) {
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<EventCategory>("academic");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [allDay, setAllDay] = useState(false);
  const [startTime, setStartTime] = useState("10:00");
  const [endTime, setEndTime] = useState("13:00");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [rules, setRules] = useState<AudienceRule[]>([{ kind: "role", role: "students" }]);
  const [rsvp, setRsvp] = useState(false);
  const [consent, setConsent] = useState(false);
  const [notify, setNotify] = useState(true);
  const [tried, setTried] = useState(false);
  const create = useCreateEvent();
  const update = useUpdateEvent();
  const estimate = useSendEstimate(rules, ["app"], "");

  useEffect(() => {
    if (!open) return;
    setTried(false);
    if (event) {
      setTitle(event.title);
      setCategory(event.category === "holiday" ? "academic" : event.category);
      setStart(event.start);
      setEnd(event.end);
      setAllDay(!event.startTime);
      setStartTime(event.startTime ?? "10:00");
      setEndTime(event.endTime ?? "13:00");
      setLocation(event.location);
      setDescription(event.description);
      setRules(event.audience.rules);
      setRsvp(!!event.rsvp);
      setConsent(!!event.consent);
      setNotify(false);
    } else {
      setTitle("");
      setCategory("academic");
      setStart(date ?? "");
      setEnd(date ?? "");
      setAllDay(false);
      setLocation("");
      setDescription("");
      setRules([{ kind: "role", role: "students" }]);
      setRsvp(false);
      setConsent(false);
      setNotify(true);
    }
  }, [open, event, date]);

  const submit = () => {
    setTried(true);
    if (!title.trim() || !start || !rules.length) return;
    const input = { title, category, start, end: end || start, startTime: allDay ? null : startTime, endTime: allDay ? null : endTime, location, description, rules, audienceLabel: labelOfRules(rules), rsvp, consent, notify };
    if (event) {
      update.mutate({ id: event.id, input }, { onSuccess: () => { toast.success("Event updated."); onOpenChange(false); } });
    } else {
      create.mutate(input, {
        onSuccess: (e) => {
          toast.success(`${e?.title ?? "Event"} added to the calendar.`, { action: e ? { label: "Open", onClick: () => navigate(commPaths.event(e.id)) } : undefined });
          onOpenChange(false);
        },
      });
    }
  };

  const Icon = EVENT_CATEGORY[category].icon;
  const minutes = toMin(endTime) - toMin(startTime);
  const when = start
    ? `${formatDateRange(start, end || start, { style: "weekdayDate" })}${allDay ? " · All day" : ` · ${formatTimeRange(`2000-01-01T${startTime}`, `2000-01-01T${endTime}`)}${minutes > 0 ? ` (${duration(minutes)})` : ""}`}`
    : "Pick a date to see when it runs.";
  const timeError = !allDay && minutes <= 0 && (!end || end === start) ? "Ends before it starts." : undefined;
  const options = [
    { label: "Collect RSVP", hint: "Ask people if they're coming.", icon: CalendarCheck, value: rsvp, set: setRsvp },
    { label: "Consent slips", hint: "Parents give permission in the app.", icon: FileSignature, value: consent, set: setConsent },
    { label: event ? "Tell everyone" : "Announce it", hint: event ? "Send the change to everyone invited." : "Post it in the app when saved.", icon: Megaphone, value: notify, set: setNotify },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl gap-6">
        <DialogHeader className="flex-row items-center gap-4">
          <span className={cn("hidden h-12 w-12 shrink-0 place-items-center rounded-tile transition-colors duration-normal sm:grid", EVENT_CATEGORY[category].soft, EVENT_CATEGORY[category].text)}>
            <Icon className="h-6 w-6" aria-hidden />
          </span>
          <div className="min-w-0 space-y-1">
            <DialogTitle>{event ? "Edit event" : "Create event"}</DialogTitle>
            <DialogDescription>Shows on the calendar and the dashboard{event ? "" : ", and in the timetable when it changes the day"}.</DialogDescription>
          </div>
        </DialogHeader>

        <div className="space-y-6">
          <FormField label="Event name" required error={tried && !title.trim() ? "Give the event a name." : undefined}>
            <Input inputSize="lg" className="text-base font-medium" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Science Exhibition" autoFocus />
          </FormField>

          <div>
            <p className="mb-2 text-sm font-medium text-fg">Category</p>
            <div role="radiogroup" aria-label="Category" className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {CATEGORIES.map((c) => {
                const on = c === category;
                const C = EVENT_CATEGORY[c];
                return (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setCategory(c)}
                    className={cn(
                      "flex items-center gap-2 rounded-control border px-3 py-2.5 text-sm font-medium transition-[background-color,border-color,color,box-shadow] duration-fast",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                      on ? cn("border-current shadow-sm", C.soft, C.text) : "border-border bg-surface text-fg hover:border-fg-muted/40 hover:bg-surface-muted/60",
                    )}
                  >
                    <C.icon className={cn("h-4 w-4 shrink-0", !on && C.text)} aria-hidden />
                    <span className="truncate">{C.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <Section icon={Clock} title="When" aside={
            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-fg">
              All day
              <Switch checked={allDay} onCheckedChange={setAllDay} aria-label="All day" />
            </label>
          }>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Starts" required error={tried && !start ? "Choose a date." : undefined}>
                <DateInput value={start} onChange={(e) => { setStart(e.target.value); if (!end || end < e.target.value) setEnd(e.target.value); }} />
              </FormField>
              <FormField label="Ends">
                <DateInput value={end} min={start} onChange={(e) => setEnd(e.target.value)} />
              </FormField>
              {!allDay && (
                <>
                  <FormField label="From">
                    <TimeSelect value={startTime} onChange={setStartTime} from="06:00" to="20:00" step={15} aria-label="Start time" />
                  </FormField>
                  <FormField label="To" error={timeError}>
                    <TimeSelect value={endTime} onChange={setEndTime} from="06:00" to="21:00" step={15} aria-label="End time" />
                  </FormField>
                </>
              )}
            </div>
            <p className="mt-4 flex items-center gap-2 rounded-control bg-surface px-3 py-2 text-sm text-fg-muted" aria-live="polite">
              <CalendarDays className="h-4 w-4 shrink-0 text-primary" aria-hidden />
              <span className={cn(start && "font-medium text-fg")}>{when}</span>
            </p>
          </Section>

          <Section icon={Users} title="Where and who">
            <div className="space-y-4">
              <FormField label="Location">
                <div className="relative">
                  <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted" aria-hidden />
                  <Input className="pl-9" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. School Ground" />
                </div>
              </FormField>
              <FormField label="Who it's for" required error={tried && !rules.length ? "Choose who the event is for." : undefined}>
                <AudienceField rules={rules} onChange={setRules} reaching={estimate.recipients} />
              </FormField>
            </div>
          </Section>

          <FormField label="Details" hint="Optional — what to bring, dress code, schedule.">
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder="Add anything people should know…" />
          </FormField>

          <div className="divide-y divide-border/60 overflow-hidden rounded-tile border border-border/60">
            {options.map((o) => (
              <label key={o.label} className={cn("flex cursor-pointer items-center gap-3 px-4 py-3 transition-colors duration-fast", o.value ? "bg-primary-soft/40" : "hover:bg-surface-muted/50")}>
                <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-control transition-colors duration-fast", o.value ? "bg-primary-soft text-primary" : "bg-surface-muted text-fg-muted")}>
                  <o.icon className="h-4 w-4" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-fg">{o.label}</span>
                  <span className="block text-xs text-fg-muted">{o.hint}</span>
                </span>
                <Switch checked={o.value} onCheckedChange={o.set} aria-label={o.label} />
              </label>
            ))}
          </div>
        </div>

        <DialogFooter>
          <span className="mr-auto hidden text-xs text-fg-muted sm:block">
            {estimate.recipients ? `Reaches about ${estimate.recipients.toLocaleString()} people` : ""}
          </span>
          <Button variant="outline" shape="pill" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button shape="pill" onClick={submit} loading={create.isPending || update.isPending}>
            {event ? "Save changes" : "Create event"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** A soft, titled group inside the dialog. */
function Section({ icon: Icon, title, aside, children }: { icon: LucideIcon; title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-tile border border-border/60 bg-surface-muted/40 p-4 sm:p-5">
      <div className="mb-4 flex items-center gap-2">
        <Icon className="h-4 w-4 text-primary" aria-hidden />
        <h3 className="flex-1 text-sm font-semibold text-fg">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const duration = (m: number) => (m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} h`);

/** iCal feed for Google Calendar / phones: a subscribe link and a one-off download. */
export function SyncDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [copied, setCopied] = useState(false);
  const calendar = useSchoolSetting("integrations.calendar");
  const feed = `webcal://${emailDomain()}/calendar/${schoolSlug()}.ics${calendar.fields.token ? `?token=${calendar.fields.token}` : ""}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(feed);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Couldn't copy. Select the link and copy it.");
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Sync to Google Calendar or a phone</DialogTitle>
          <DialogDescription>Subscribe once: new events and holidays appear automatically. Or download the file to import it.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <FormField label="Calendar feed (iCal)">
            <div className="flex gap-2">
              <Input readOnly value={feed} onFocus={(e) => e.target.select()} aria-label="Calendar feed link" />
              <Button variant="outline" shape="pill" onClick={copy} aria-live="polite">
                {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
          </FormField>
          <ol className="list-decimal space-y-1 pl-5 text-sm text-fg-muted">
            <li>Google Calendar: Other calendars › + › From URL, paste the link.</li>
            <li>iPhone: Settings › Calendar › Accounts › Add subscribed calendar.</li>
          </ol>
          <p className="flex items-center gap-2 text-xs text-fg-muted">
            <Link2 className="h-3.5 w-3.5" aria-hidden /> The feed goes live with the backend; the download works now.
          </p>
        </div>
        <DialogFooter>
          <Button
            variant="outline-primary"
            shape="pill"
            onClick={() => {
              downloadIcs(`${schoolSlug()}-calendar.ics`, calendarService.ics());
              toast.success("Calendar file downloaded.");
            }}
          >
            <Download aria-hidden />
            Download .ics
          </Button>
          <Button shape="pill" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
