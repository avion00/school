import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, Copy, Download, Link2 } from "lucide-react";
import { toast } from "sonner";

import { AudienceField } from "@/components/communication/compose/AudienceField";
import { labelOfRules } from "@/components/communication/compose/audienceOptions";
import { EVENT_CATEGORY, commPaths } from "@/components/communication/meta";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/DateInput";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { TimeSelect } from "@/components/ui/TimeSelect";
import { useCreateEvent, useSendEstimate, useUpdateEvent } from "@/hooks/communication/useCommunication";
import { downloadIcs } from "@/lib/communication/ics";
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{event ? "Edit event" : "Create event"}</DialogTitle>
          <DialogDescription>Events show on the calendar, the dashboard and, when they change the day, in the timetable.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <FormField label="Title" required error={tried && !title.trim() ? "Give the event a title." : undefined}>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Science Exhibition" />
          </FormField>
          <FormField label="Category">
            <SegmentedControl ariaLabel="Category" semantics="radio" variant="pills" size="sm" value={category} onChange={(v) => setCategory(v as EventCategory)} options={CATEGORIES.map((c) => ({ value: c, label: EVENT_CATEGORY[c].label, icon: EVENT_CATEGORY[c].icon }))} />
          </FormField>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Starts" required error={tried && !start ? "Choose a date." : undefined}>
              <DateInput value={start} onChange={(e) => { setStart(e.target.value); if (!end || end < e.target.value) setEnd(e.target.value); }} />
            </FormField>
            <FormField label="Ends">
              <DateInput value={end} min={start} onChange={(e) => setEnd(e.target.value)} />
            </FormField>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex h-10 items-center gap-2 text-sm text-fg">
              <Switch checked={allDay} onCheckedChange={setAllDay} aria-label="All day" />
              All day
            </label>
            {!allDay && (
              <>
                <FormField label="From" className="w-36">
                  <TimeSelect value={startTime} onChange={setStartTime} from="06:00" to="20:00" step={15} aria-label="Start time" />
                </FormField>
                <FormField label="To" className="w-36">
                  <TimeSelect value={endTime} onChange={setEndTime} from="06:00" to="21:00" step={15} aria-label="End time" />
                </FormField>
              </>
            )}
          </div>
          <FormField label="Location">
            <Input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. School Ground" />
          </FormField>
          <FormField label="Who it's for" required error={tried && !rules.length ? "Choose who the event is for." : undefined}>
            <AudienceField rules={rules} onChange={setRules} reaching={estimate.recipients} />
          </FormField>
          <FormField label="Details">
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
          </FormField>
          <div className="flex flex-wrap gap-x-6 gap-y-3">
            {(
              [
                ["Collect RSVP", rsvp, setRsvp],
                ["Consent slips", consent, setConsent],
                [event ? "Tell everyone about the change" : "Announce in the app", notify, setNotify],
              ] as const
            ).map(([label, value, set]) => (
              <label key={label} className="flex items-center gap-2 text-sm text-fg">
                <Switch checked={value} onCheckedChange={set} aria-label={label} />
                {label}
              </label>
            ))}
          </div>
        </div>
        <DialogFooter>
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
