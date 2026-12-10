import { useEffect, useMemo, useState } from "react";
import { Plus, Search, Sparkles, X } from "lucide-react";
import { toast } from "sonner";

import { DURATIONS, MODE, MODES, PURPOSE, PURPOSES, TYPE } from "@/components/parents/meetings/meetingMeta";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/DateInput";
import { Drawer } from "@/components/ui/drawer";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { TimeSelect } from "@/components/ui/TimeSelect";
import { useChildFacts, useMeetingParent, useMeetingSettings, useMeetingStaff, useMeetingWrite, useSuggestedTimes } from "@/hooks/parents/useMeetings";
import { useParentSearch } from "@/hooks/parents/useParentTools";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useFormat } from "@/hooks/useFormat";
import { cn } from "@/lib/utils";
import { aiService } from "@/services/aiService";
import { meetingsService } from "@/services/meetingsService";
import type { MeetingMode, MeetingPurpose, MeetingType } from "@/types/meetings";

export interface ScheduleDefaults {
  parentId?: string;
  studentId?: string;
  purpose?: MeetingPurpose;
  /** A start to offer first (✨ "Best time for working parents"). */
  prefer?: string;
  type?: MeetingType;
}

const errorText = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

function ParentBlock({ id, studentIds, onToggleChild, onRemove, onLoaded }: { id: string; studentIds: string[]; onToggleChild: (sid: string) => void; onRemove: () => void; onLoaded: (p: { nepali: boolean; firstChild?: string }) => void }) {
  const q = useMeetingParent(id);
  const p = q.data;
  useEffect(() => {
    if (p) onLoaded({ nepali: p.nepali, firstChild: p.children[0]?.id });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p?.id]);
  if (!p) return <Skeleton className="h-16 w-full rounded-control" />;
  return (
    <div className="flex items-start gap-3 rounded-control border border-border p-3">
      <PersonAvatar name={p.name} src={p.photo ?? undefined} size="md" />
      <div className="min-w-0 flex-1 space-y-2">
        <p className="truncate text-sm font-medium text-fg">{p.name}</p>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={`${p.name}'s children`}>
          {p.children.map((c) => {
            const on = studentIds.includes(c.id);
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={on}
                onClick={() => onToggleChild(c.id)}
                className={cn(
                  "rounded-pill border px-2.5 py-1 text-xs font-medium transition-colors duration-fast",
                  on ? "border-primary bg-primary-soft text-primary-dark dark:text-fg" : "border-border text-fg-muted hover:bg-surface-muted",
                )}
              >
                {c.firstName} · {c.label}
              </button>
            );
          })}
        </div>
      </div>
      <button type="button" onClick={onRemove} aria-label={`Remove ${p.name}`} className="rounded-pill p-1 text-fg-muted hover:bg-surface-muted">
        <X className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}

function ParentFinder({ onPick, exclude }: { onPick: (id: string) => void; exclude: string[] }) {
  const [q, setQ] = useState("");
  const term = useDebouncedValue(q, 200);
  const search = useParentSearch(term);
  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted" aria-hidden />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, phone or child's name" className="pl-9" aria-label="Find a parent" />
      </div>
      {term.trim().length >= 2 && (
        <ul className="max-h-48 overflow-y-auto rounded-control border border-border" aria-live="polite">
          {(search.data ?? [])
            .filter((p) => !exclude.includes(p.id))
            .map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => {
                    onPick(p.id);
                    setQ("");
                  }}
                  className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-surface-muted"
                >
                  <PersonAvatar name={p.name} src={p.photo ?? undefined} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-fg">{p.name}</span>
                    <span className="block truncate text-xs text-fg-muted">{p.children.map((c) => `${c.firstName} · ${c.label}`).join(", ")}</span>
                  </span>
                </button>
              </li>
            ))}
          {search.data?.length === 0 && <li className="px-3 py-2 text-sm text-fg-muted">No parent found.</li>}
        </ul>
      )}
    </div>
  );
}

/** "+ Schedule Meeting": who, what about, how, when — then the invite goes out. */
export function ScheduleMeetingDrawer({ open, onClose, defaults, onCreated }: { open: boolean; onClose: () => void; defaults: ScheduleDefaults; onCreated: (id: string) => void }) {
  const format = useFormat();
  const [type, setType] = useState<MeetingType>("one-to-one");
  const [parentIds, setParentIds] = useState<string[]>([]);
  const [studentIds, setStudentIds] = useState<string[]>([]);
  const [staffIds, setStaffIds] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const [purpose, setPurpose] = useState<MeetingPurpose>("academic");
  const [topic, setTopic] = useState("");
  const [mode, setMode] = useState<MeetingMode>("in-person");
  const [start, setStart] = useState("");
  const [custom, setCustom] = useState(false);
  const [duration, setDuration] = useState(20);
  const [agenda, setAgenda] = useState<string[]>([""]);
  const [reminders, setReminders] = useState(true);
  const [askConfirm, setAskConfirm] = useState(true);
  const [nepali, setNepali] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const [tried, setTried] = useState(false);
  const create = useMeetingWrite(meetingsService.create);
  const settings = useMeetingSettings().data;

  useEffect(() => {
    if (!open) return;
    setType(defaults.type ?? "one-to-one");
    setParentIds(defaults.parentId ? [defaults.parentId] : []);
    setStudentIds(defaults.studentId ? [defaults.studentId] : []);
    setStaffIds([]);
    setAdding(false);
    setPurpose(defaults.purpose ?? "academic");
    setTopic("");
    setMode(settings?.mode ?? "in-person");
    setStart(defaults.prefer ?? "");
    setCustom(false);
    setDuration(settings?.durationMin ?? 20);
    setAgenda([""]);
    setReminders(settings?.reminders ?? true);
    setAskConfirm(settings?.askConfirm ?? true);
    setNepali(false);
    setTried(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaults]);

  const staff = useMeetingStaff(studentIds);
  // The class teacher is the default "with".
  useEffect(() => {
    if (staff.data?.length && !staffIds.length) setStaffIds([staff.data[0].id]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staff.data]);

  const times = useSuggestedTimes({ staffIds, parentIds, durationMin: duration, prefer: defaults.prefer });
  useEffect(() => {
    if (!custom && times.data?.length && !times.data.some((t) => t.start === start)) setStart(times.data[0].start);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [times.data]);

  const facts = useChildFacts(studentIds[0], parentIds[0], purpose);
  const staffById = useMemo(() => new Map((staff.data ?? []).map((s) => [s.id, s])), [staff.data]);

  const errors = {
    parent: !parentIds.length ? "Choose a parent." : null,
    staff: !staffIds.length ? "Choose who the parent meets." : null,
    start: !start ? "Pick a time." : null,
    topic: purpose === "other" && !topic.trim() ? "Say what the meeting is about." : null,
  };
  const invalid = Object.values(errors).some(Boolean);

  const draftAgenda = async () => {
    if (!facts.data) return;
    setDrafting(true);
    try {
      const items = await aiService.draftMeetingAgenda(facts.data);
      setAgenda(items);
      toast.success("Agenda drafted", { description: `From ${facts.data.firstName}'s attendance, results and fees. Edit it as you like.` });
    } catch (e) {
      toast.error(errorText(e, "Couldn't draft the agenda."));
    } finally {
      setDrafting(false);
    }
  };

  const send = () => {
    setTried(true);
    if (invalid) return;
    create.mutate(
      { type, parentIds, studentIds, staffIds, purpose, topic, mode, start, durationMin: duration, agenda, reminders, askConfirm, nepali },
      {
        onSuccess: (m) => {
          toast.success("Invite sent", { description: `${format.date(m.start.slice(0, 10), { style: "weekdayDay" })} at ${format.time(m.start.slice(11, 16))}${m.link ? " · link created" : ""}.` });
          onCreated(m.id);
          onClose();
        },
        onError: (e) => toast.error(errorText(e, "Couldn't send the invite.")),
      },
    );
  };

  const showErr = (k: keyof typeof errors) => (tried ? errors[k] ?? undefined : undefined);

  return (
    <Drawer
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Schedule a Meeting"
      description="We'll find a time and send the invite"
      widthClassName="sm:max-w-xl"
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button variant="outline" shape="pill" onClick={onClose}>
            Cancel
          </Button>
          <Button shape="pill" onClick={send} disabled={create.isPending}>
            {create.isPending ? "Sending…" : "Send Invite"}
          </Button>
        </div>
      }
    >
      <div className="space-y-5 p-5">
        <SegmentedControl
          options={(Object.keys(TYPE) as MeetingType[]).map((v) => ({ value: v, label: TYPE[v] }))}
          value={type}
          onChange={(v) => setType(v as MeetingType)}
          ariaLabel="Meeting type"
          semantics="radio"
          stretch
        />

        <FormField label={type === "group" ? "Parents" : "Parent"} error={showErr("parent")} required>
          <div className="space-y-2">
            {parentIds.map((id) => (
              <ParentBlock
                key={id}
                id={id}
                studentIds={studentIds}
                onToggleChild={(sid) => setStudentIds((s) => (s.includes(sid) ? s.filter((x) => x !== sid) : [...s, sid]))}
                onRemove={() => setParentIds((p) => p.filter((x) => x !== id))}
                onLoaded={({ nepali: ne, firstChild }) => {
                  if (ne) setNepali(true);
                  if (firstChild) setStudentIds((s) => (s.length ? s : [firstChild]));
                }}
              />
            ))}
            {(type === "group" || parentIds.length === 0) && <ParentFinder exclude={parentIds} onPick={(id) => setParentIds((p) => (type === "group" ? [...p, id] : [id]))} />}
          </div>
        </FormField>

        <FormField label="With" error={showErr("staff")} required>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              {staffIds.map((id) => {
                const s = staffById.get(id);
                return (
                  <span key={id} className="inline-flex items-center gap-2 rounded-pill border border-border bg-surface py-1 pl-1 pr-2 text-sm">
                    <PersonAvatar name={s?.name ?? "Staff"} src={s?.photo ?? undefined} size="xs" />
                    <span className="font-medium text-fg">{s?.name ?? "Staff"}</span>
                    {s && <span className="text-xs text-fg-muted">{s.role}</span>}
                    <button type="button" aria-label={`Remove ${s?.name ?? "staff"}`} onClick={() => setStaffIds((x) => x.filter((y) => y !== id))} className="rounded-pill p-0.5 text-fg-muted hover:bg-surface-muted">
                      <X className="h-3.5 w-3.5" aria-hidden />
                    </button>
                  </span>
                );
              })}
              <Button variant="outline" size="sm" shape="pill" onClick={() => setAdding((a) => !a)} disabled={!studentIds.length} aria-expanded={adding}>
                <Plus aria-hidden />
                Add
              </Button>
            </div>
            {adding && (
              <div className="flex flex-wrap gap-1.5 rounded-control border border-border p-2">
                {(staff.data ?? [])
                  .filter((s) => !staffIds.includes(s.id))
                  .map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setStaffIds((x) => [...x, s.id]);
                        setAdding(false);
                      }}
                      className="rounded-pill border border-border px-2.5 py-1 text-xs text-fg hover:bg-surface-muted"
                    >
                      {s.name} <span className="text-fg-muted">· {s.role}</span>
                    </button>
                  ))}
              </div>
            )}
          </div>
        </FormField>

        <FormField label="Purpose" error={showErr("topic")} required>
          <div className="space-y-2">
            <SegmentedControl options={PURPOSES.map((v) => ({ value: v, label: PURPOSE[v] }))} value={purpose} onChange={(v) => setPurpose(v as MeetingPurpose)} ariaLabel="Purpose" semantics="radio" variant="pills" />
            {purpose === "other" && <Input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="What is it about?" aria-label="What the meeting is about" />}
          </div>
        </FormField>

        <FormField label="How" hint={MODE[mode].online ? "A meeting link will be created automatically" : mode === "phone" ? "We'll call the parent on their saved number" : "At school — the parent signs in at the front desk"}>
          <div role="radiogroup" aria-label="How" className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {MODES.map((m) => {
              const on = m === mode;
              const Icon = MODE[m].icon;
              return (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setMode(m)}
                  className={cn(
                    "flex flex-col items-center gap-1.5 rounded-tile border px-2 py-3 text-xs font-medium transition-colors duration-fast",
                    on ? "border-primary bg-primary-soft text-primary-dark dark:text-fg" : "border-border text-fg-muted hover:bg-surface-muted",
                  )}
                >
                  <Icon className="h-5 w-5" aria-hidden />
                  {MODE[m].label}
                </button>
              );
            })}
          </div>
        </FormField>

        <FormField label="✨ Suggested times" error={showErr("start")} required>
          <div className="space-y-2">
            {!custom &&
              (times.isPending && parentIds.length && staffIds.length ? (
                <div className="grid gap-2 sm:grid-cols-3">
                  {[0, 1, 2].map((i) => (
                    <Skeleton key={i} className="h-16 rounded-tile" />
                  ))}
                </div>
              ) : !parentIds.length || !staffIds.length ? (
                <p className="text-sm text-fg-muted">Choose the parent and staff to see when everyone is free.</p>
              ) : (
                <div role="radiogroup" aria-label="Suggested times" className="grid gap-2 sm:grid-cols-3">
                  {(times.data ?? []).map((t) => {
                    const on = t.start === start;
                    return (
                      <button
                        key={t.start}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => setStart(t.start)}
                        className={cn("rounded-tile border px-3 py-2.5 text-left transition-colors duration-fast", on ? "border-ai bg-ai-light" : "border-border hover:bg-surface-muted")}
                      >
                        <span className="block text-sm font-semibold text-fg">{format.date(t.start.slice(0, 10), { style: "weekdayDay" })}</span>
                        <span className="block text-sm tabular text-fg">{format.time(t.start.slice(11, 16))}</span>
                        <span className={cn("block text-xs", on ? "text-ai" : "text-fg-muted")}>{t.reason}</span>
                      </button>
                    );
                  })}
                  {times.data?.length === 0 && <p className="text-sm text-fg-muted sm:col-span-3">No shared free time in the next two weeks — pick one yourself.</p>}
                </div>
              ))}
            {custom ? (
              <div className="flex flex-wrap items-center gap-2">
                <DatePicker value={start.slice(0, 10)} onChange={(d) => setStart(`${d}T${start.slice(11, 16) || "15:00"}`)} label="Meeting date" />
                <TimeSelect value={start.slice(11, 16)} onChange={(t) => setStart(`${start.slice(0, 10)}T${t}`)} from="07:00" to="19:00" step={15} aria-label="Meeting time" />
                <Button variant="link" size="sm" onClick={() => setCustom(false)}>
                  Use a suggestion
                </Button>
              </div>
            ) : (
              <Button variant="link" size="sm" className="px-0" onClick={() => setCustom(true)}>
                Pick another time
              </Button>
            )}
          </div>
        </FormField>

        <FormField label="Duration">
          <SegmentedControl options={DURATIONS.map((d) => ({ value: String(d), label: `${d} min` }))} value={String(duration)} onChange={(v) => setDuration(Number(v))} ariaLabel="Duration" semantics="radio" />
        </FormField>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium text-fg">Agenda</p>
            <Button variant="ai-outline" size="sm" shape="pill" onClick={draftAgenda} disabled={!facts.data || drafting}>
              <Sparkles aria-hidden />
              {drafting ? "Drafting…" : "Draft agenda"}
            </Button>
          </div>
          <ul className="space-y-1.5">
            {agenda.map((a, i) => (
              <li key={i} className="flex items-center gap-2">
                <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-pill bg-primary" />
                <Input value={a} onChange={(e) => setAgenda((list) => list.map((x, j) => (j === i ? e.target.value : x)))} placeholder="Add a point" aria-label={`Agenda point ${i + 1}`} />
                {agenda.length > 1 && (
                  <button type="button" aria-label={`Remove point ${i + 1}`} onClick={() => setAgenda((list) => list.filter((_, j) => j !== i))} className="rounded-pill p-1 text-fg-muted hover:bg-surface-muted">
                    <X className="h-4 w-4" aria-hidden />
                  </button>
                )}
              </li>
            ))}
          </ul>
          <Button variant="ghost" size="sm" shape="pill" onClick={() => setAgenda((l) => [...l, ""])}>
            <Plus aria-hidden />
            Add point
          </Button>
        </div>

        <div className="divide-y divide-border/60 rounded-tile border border-border">
          {[
            { label: "Reminders", hint: "1 day and 1 hour before", value: reminders, set: setReminders },
            { label: "Ask parent to confirm", hint: "They tap Yes in the app", value: askConfirm, set: setAskConfirm },
            { label: "Send in Nepali", hint: "The parent's language", value: nepali, set: setNepali },
          ].map((row) => (
            <div key={row.label} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-fg">{row.label}</p>
                <p className="text-xs text-fg-muted">{row.hint}</p>
              </div>
              <Switch checked={row.value} onCheckedChange={row.set} aria-label={row.label} />
            </div>
          ))}
        </div>
      </div>
    </Drawer>
  );
}
