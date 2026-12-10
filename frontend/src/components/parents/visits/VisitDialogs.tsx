import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { toast } from "sonner";

import { ActionDialog } from "@/components/academics/shared";
import { PersonAvatar } from "@/components/ui/avatar";
import { DateInput } from "@/components/ui/DateInput";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { useParentSearch, useSlots, useToolWrite } from "@/hooks/parents/useParentTools";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useFormat } from "@/hooks/useFormat";
import { cn } from "@/lib/utils";
import { parentToolsService, ROLE_LABEL, type PersonLite } from "@/services/parentToolsService";
import type { AppointmentMode, StaffAvailability } from "@/types/parents";

const MODES: { value: AppointmentMode; label: string }[] = [
  { value: "in-person", label: "In person" },
  { value: "phone", label: "Phone" },
  { value: "online", label: "Online" },
];

const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

/** Who, when (a free slot of that person's hours) — shared by booking, confirming and suggesting. */
function SlotFields({
  staff,
  staffId,
  setStaffId,
  date,
  setDate,
  slot,
  setSlot,
  today,
}: {
  staff: StaffAvailability[];
  staffId: string;
  setStaffId: (v: string) => void;
  date: string;
  setDate: (v: string) => void;
  slot: string;
  setSlot: (v: string) => void;
  today: string;
}) {
  const format = useFormat();
  const slots = useSlots(staffId, date);
  const free = (slots.data ?? []).filter((s) => s.free);
  const taken = (slots.data ?? []).filter((s) => !s.free);
  useEffect(() => {
    if (slot && !free.some((s) => s.start === slot)) setSlot("");
  }, [free, slot, setSlot]);
  return (
    <>
      <FormField label="Meet with">
        <PremiumSelect
          aria-label="Meet with"
          value={staffId}
          onChange={(v) => {
            setStaffId(v);
            setSlot("");
          }}
          placeholder="Choose a person"
          options={staff.map((s) => ({ value: s.staffId, label: `${s.name} · ${ROLE_LABEL[s.role]}` }))}
        />
      </FormField>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Date">
          <DateInput value={date} min={today} onChange={(e) => setDate(e.target.value)} aria-label="Date" />
        </FormField>
        <FormField label="Time" hint={staffId && date ? (free.length ? `${free.length} free` : taken[0]?.reason ?? "No hours that day") : undefined}>
          <PremiumSelect
            aria-label="Time"
            value={slot}
            onChange={setSlot}
            disabled={!free.length}
            placeholder={staffId && date ? (free.length ? "Choose a time" : "Nothing free") : "Choose person and date"}
            options={free.map((s) => ({ value: s.start, label: `${format.time(`${s.start}:00`)} – ${format.time(`${s.end}:00`)}` }))}
          />
        </FormField>
      </div>
    </>
  );
}

function useSlotState(initial: { staffId?: string; date: string }) {
  const [staffId, setStaffId] = useState(initial.staffId ?? "");
  const [date, setDate] = useState(initial.date);
  const [slot, setSlot] = useState("");
  return { staffId, setStaffId, date, setDate, slot, setSlot };
}

/** + Book Appointment: a parent, their children, who and when, what about. */
export function BookAppointmentDialog({ open, onClose, staff, today, slotMinutes }: { open: boolean; onClose: () => void; staff: StaffAvailability[]; today: string; slotMinutes: (staffId: string) => number }) {
  const [q, setQ] = useState("");
  const term = useDebouncedValue(q, 200);
  const search = useParentSearch(term);
  const [parent, setParent] = useState<PersonLite | null>(null);
  const [children, setChildren] = useState<string[]>([]);
  const [purpose, setPurpose] = useState("");
  const [mode, setMode] = useState<AppointmentMode>("in-person");
  const [link, setLink] = useState("");
  const s = useSlotState({ date: today });
  const book = useToolWrite(parentToolsService.book);

  useEffect(() => {
    if (!open) {
      setQ("");
      setParent(null);
      setChildren([]);
      setPurpose("");
      setMode("in-person");
      setLink("");
      s.setSlot("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const end = (start: string) => {
    const m = Number(start.slice(11, 13)) * 60 + Number(start.slice(14, 16)) + slotMinutes(s.staffId);
    return `${start.slice(0, 11)}${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  };

  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      wide
      title="Book an appointment"
      description="The parent gets a confirmation by app and SMS, and a reminder the day before."
      confirm="Book"
      busy={book.isPending}
      disabled={!parent || !s.slot || !purpose.trim()}
      onConfirm={() =>
        book.mutate(
          { guardianId: parent!.id, studentIds: children, staffId: s.staffId, purpose, mode, link, start: s.slot, end: end(s.slot) },
          {
            onSuccess: () => {
              toast.success(`Booked: ${parent!.name}.`, { description: "Confirmation sent to the parent." });
              onClose();
            },
            onError: (e) => toast.error(errorText(e, "Couldn't book.")),
          },
        )
      }
    >
      {parent ? (
        <div className="flex items-center gap-3 rounded-control border border-border p-3">
          <PersonAvatar name={parent.name} src={parent.photo ?? undefined} size="md" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-fg">{parent.name}</p>
            <p className="text-xs text-fg-muted tabular">{parent.phone ?? "No phone"}</p>
          </div>
          <button type="button" onClick={() => setParent(null)} className="rounded-pill px-2 py-1 text-xs font-medium text-primary hover:bg-primary-soft">
            Change
          </button>
        </div>
      ) : (
        <FormField label="Parent">
          <div className="space-y-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted" aria-hidden />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, phone or child's name" className="pl-9" aria-label="Find a parent" />
            </div>
            {term.trim().length >= 2 && (
              <ul className="max-h-48 overflow-y-auto rounded-control border border-border" aria-live="polite">
                {(search.data ?? []).map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setParent(p);
                        setChildren(p.children.slice(0, 1).map((c) => c.id));
                      }}
                      className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-surface-muted focus-visible:bg-surface-muted focus-visible:outline-none"
                    >
                      <PersonAvatar name={p.name} src={p.photo ?? undefined} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm text-fg">{p.name}</span>
                        <span className="block truncate text-xs text-fg-muted">{p.children.map((c) => `${c.firstName} ${c.label}`).join(", ")}</span>
                      </span>
                    </button>
                  </li>
                ))}
                {search.data && !search.data.length && <li className="px-3 py-2 text-xs text-fg-muted">No parent found.</li>}
              </ul>
            )}
          </div>
        </FormField>
      )}
      {parent && parent.children.length > 1 && (
        <FormField label="About">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Children">
            {parent.children.map((c) => {
              const on = children.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setChildren((cur) => (on ? cur.filter((x) => x !== c.id) : [...cur, c.id]))}
                  className={cn("rounded-pill border px-3 py-1 text-xs font-medium transition-colors duration-fast", on ? "border-primary bg-primary-soft text-primary" : "border-border text-fg hover:bg-surface-muted")}
                >
                  {c.firstName} · {c.label}
                </button>
              );
            })}
          </div>
        </FormField>
      )}
      <SlotFields staff={staff} today={today} {...s} />
      <FormField label="What is it about?">
        <Input value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="Progress after the terminal exam" />
      </FormField>
      <FormField label="How">
        <SegmentedControl options={MODES} value={mode} onChange={setMode} ariaLabel="Meeting mode" semantics="radio" size="sm" />
      </FormField>
      {mode === "online" && (
        <FormField label="Meeting link" hint="Sent to the parent with the confirmation.">
          <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://meet.google.com/…" inputMode="url" />
        </FormField>
      )}
    </ActionDialog>
  );
}

/** Confirm a request at another slot, or suggest one to the parent. */
export function SlotDialog({
  open,
  onClose,
  mode,
  appointment,
  staff,
  today,
}: {
  open: boolean;
  onClose: () => void;
  mode: "confirm" | "suggest" | "move";
  appointment: { id: string; withStaffId: string | null; start: string; end: string; parentName: string } | null;
  staff: StaffAvailability[];
  today: string;
}) {
  const s = useSlotState({ staffId: appointment?.withStaffId ?? undefined, date: appointment?.start.slice(0, 10) ?? today });
  const length = useMemo(() => {
    if (!appointment) return 30;
    const m = (iso: string) => Number(iso.slice(11, 13)) * 60 + Number(iso.slice(14, 16));
    return m(appointment.end) - m(appointment.start);
  }, [appointment]);
  useEffect(() => {
    if (open && appointment) {
      s.setStaffId(appointment.withStaffId ?? "");
      s.setDate(appointment.start.slice(0, 10) < today ? today : appointment.start.slice(0, 10));
      s.setSlot("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, appointment?.id]);
  const confirm = useToolWrite(({ id, slot }: { id: string; slot: { staffId: string; start: string; end: string } }) =>
    mode === "suggest" ? parentToolsService.suggest(id, slot) : mode === "move" ? parentToolsService.reschedule(id, slot.start, slot.end, slot.staffId) : parentToolsService.confirm(id, slot),
  );
  const end = (start: string) => {
    const m = Number(start.slice(11, 13)) * 60 + Number(start.slice(14, 16)) + length;
    return `${start.slice(0, 11)}${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  };
  const copy = {
    confirm: { title: "Confirm at a time", button: "Confirm", done: "Confirmed", description: "The parent gets the confirmation by app and SMS." },
    suggest: { title: "Suggest another time", button: "Send suggestion", done: "Suggestion sent", description: "The parent is asked whether the new time suits them." },
    move: { title: "Move appointment", button: "Move", done: "Moved", description: "The parent is told the new time." },
  }[mode];
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title={`${copy.title}${appointment ? `: ${appointment.parentName}` : ""}`}
      description={copy.description}
      confirm={copy.button}
      busy={confirm.isPending}
      disabled={!s.slot}
      onConfirm={() =>
        appointment &&
        confirm.mutate(
          { id: appointment.id, slot: { staffId: s.staffId, start: s.slot, end: end(s.slot) } },
          {
            onSuccess: () => {
              toast.success(`${copy.done}.`);
              onClose();
            },
            onError: (e) => toast.error(errorText(e, "Couldn't save.")),
          },
        )
      }
    >
      <SlotFields staff={staff} today={today} {...s} />
    </ActionDialog>
  );
}
