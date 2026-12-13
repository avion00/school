import { useEffect, useMemo, useState } from "react";
import { Award, CalendarPlus, Check, Heart, MessageSquare, Sparkles, UserCheck, Users } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { ActionDialog } from "@/components/academics/shared";
import { commPaths } from "@/components/communication/meta";
import { PrintSheet } from "@/components/print/PrintSheet";
import { CertificateSheet, type CertificateDoc } from "@/components/reports/CertificateSheet";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { PersonAvatar } from "@/components/ui/avatar";
import { AvatarGroup } from "@/components/ui/avatar-group";
import { BulkActionBar } from "@/components/ui/BulkActionBar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/EmptyState";
import { SearchField } from "@/components/ui/FilterBar";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { useMatchPreview, useParentsBySkill, useToolWrite } from "@/hooks/parents/useParentTools";
import { useFormat } from "@/hooks/useFormat";
import { usePrint } from "@/hooks/usePrint";
import { useSchoolDocumentProfile } from "@/hooks/useSchoolDocumentProfile";
import { formatSerial, templateOf } from "@/lib/reports/certificates";
import { cn } from "@/lib/utils";
import { parentToolsService, type VolunteerRow } from "@/services/parentToolsService";
import type { VolunteerAvailability } from "@/types/parents";

type Overview = NonNullable<Awaited<ReturnType<typeof parentToolsService.getVolunteers>>>;
type ShiftRow = Overview["shifts"][number];

const AVAILABILITY: Record<VolunteerAvailability, string> = { weekdays: "Weekdays", weekends: "Weekends", "events-only": "Events only" };
const CHECK = { "not-required": null, pending: { tone: "warning" as const, label: "Check pending" }, done: { tone: "success" as const, label: "Checked" } };
const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : "Couldn't save.");

/* ── Volunteers ───────────────────────────────────────────────────────── */

export function VolunteersTable({ data }: { data: Overview }) {
  const format = useFormat();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [skill, setSkill] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const thank = useToolWrite(parentToolsService.thankVolunteers);
  const certs = useToolWrite(parentToolsService.certificates);
  const profile = useSchoolDocumentProfile();
  const { printing, print } = usePrint();
  const [sheets, setSheets] = useState<CertificateDoc[]>([]);

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    return data.volunteers.filter(
      (v) => (!skill || v.skills.includes(skill)) && (!term || v.parent.name.toLowerCase().includes(term) || v.skills.some((s) => s.toLowerCase().includes(term)) || v.parent.children.some((c) => c.firstName.toLowerCase().includes(term))),
    );
  }, [data.volunteers, q, skill]);

  const printCertificates = (ids: string[]) =>
    certs.mutate(ids, {
      onSuccess: (list) => {
        setSheets(
          list.map((c, i) => ({
            type: "volunteer",
            serial: formatSerial(templateOf("volunteer").prefix, Number(data.year), i + 1),
            date: new Date().toISOString().slice(0, 10),
            personName: c.name,
            photoUrl: null,
            fields: { name: c.name, hours: format.number(c.hours), year: data.year },
            options: { language: "en", photo: false, qr: false, signature: true, conduct: "", reason: "", allowDues: false },
          })),
        );
        print();
      },
      onError: fail,
    });

  const columns: DataTableColumn<VolunteerRow>[] = [
    {
      key: "name",
      header: "Volunteer",
      card: "title",
      sortValue: (v) => v.parent.name,
      render: (v) => (
        <div className="flex min-w-0 items-center gap-3">
          <PersonAvatar name={v.parent.name} src={v.parent.photo ?? undefined} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-medium text-fg">{v.parent.name}</p>
            <p className="truncate text-xs text-fg-muted">{v.parent.children.map((c) => `${c.firstName} · ${c.label}`).join(", ")}</p>
          </div>
        </div>
      ),
    },
    {
      key: "skills",
      header: "Skills",
      render: (v) => (
        <div className="flex flex-wrap gap-1">
          {v.skills.slice(0, 3).map((s) => (
            <StatusChip key={s} tone="neutral">{s}</StatusChip>
          ))}
          {v.skills.length > 3 && <span className="text-xs text-fg-muted">+{v.skills.length - 3}</span>}
        </div>
      ),
    },
    { key: "when", header: "Free", showFrom: 760, render: (v) => <span className="text-sm text-fg-muted">{AVAILABILITY[v.availability]}</span> },
    { key: "hours", header: "Hours", align: "right", sortValue: (v) => v.hours, render: (v) => <span className="font-semibold tabular">{format.number(v.hours)}</span> },
    { key: "last", header: "Last helped", showFrom: 900, sortValue: (v) => v.lastVolunteeredOn ?? "", render: (v) => <span className="text-sm text-fg-muted">{v.lastVolunteeredOn ? format.date(v.lastVolunteeredOn) : "Not yet"}</span> },
    {
      key: "check",
      header: "Check",
      showFrom: 1000,
      render: (v) => {
        const c = CHECK[v.backgroundCheckStatus];
        return c ? <StatusChip tone={c.tone}>{c.label}</StatusChip> : <span className="text-xs text-fg-muted">Not needed</span>;
      },
    },
  ];

  return (
    <Card bodyClassName="space-y-4" title="Volunteers" subtitle={`${format.number(rows.length)} of ${format.number(data.volunteers.length)}`} wrapHeader
      actions={
        selected.length ? (
          <BulkActionBar
            count={selected.length}
            onClear={() => setSelected([])}
            actions={[
              { label: "Thank you", icon: Heart, onClick: () => thank.mutate(selected, { onSuccess: (n) => { toast.success(`Thank-you message sent to ${format.number(n)} volunteers.`); setSelected([]); }, onError: fail }) },
              { label: "Certificate", icon: Award, onClick: () => printCertificates(selected) },
              { label: "Message", icon: MessageSquare, permission: "communication.create", onClick: () => navigate(commPaths.compose({ to: `people:${selected.join(",")}` })) },
            ]}
          />
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <SearchField value={q} onChange={setQ} placeholder="Name, skill or child" label="Search volunteers" className="w-56" />
            <PremiumSelect aria-label="Skill" size="pill" value={skill} onChange={setSkill} options={[{ value: "", label: "All skills" }, ...data.skills.map((s) => ({ value: s.skill, label: `${s.skill} (${s.count})` }))]} />
          </div>
        )
      }
    >
      <DataTable
        caption="Parent volunteers"
        columns={columns}
        rows={rows}
        rowKey={(v) => v.guardianId}
        selection={{ selected, onChange: setSelected }}
        rowActions={(v) => (
          <Button size="sm" variant="ghost" shape="pill" aria-label={`Print certificate for ${v.parent.name}`} onClick={() => printCertificates([v.guardianId])}>
            <Award aria-hidden />
          </Button>
        )}
        windowed={{ rowHeight: 60, resetKey: `${q}|${skill}` }}
        cardsOnPhone
        empty={{ title: "No volunteers match", description: "Try another skill or clear the search." }}
      />
      {printing && profile.data && sheets.length > 0 && (
        <PrintSheet title={`Volunteer certificates ${data.year}`}>
          {sheets.map((doc, i) => (
            <div key={doc.serial} className={cn(i > 0 && "break-before-page")}>
              <CertificateSheet doc={doc} profile={profile.data!} />
            </div>
          ))}
        </PrintSheet>
      )}
    </Card>
  );
}

/* ── Shifts ───────────────────────────────────────────────────────────── */

/** Who auto-match would ask (one shift, or every open one); "Ask" invites and messages them. */
export function MatchDialog({ shiftIds, onClose }: { shiftIds: string[] | null; onClose: () => void }) {
  const preview = useMatchPreview(shiftIds);
  const invite = useToolWrite(async (plan: { shiftId: string; ids: string[] }[]) => {
    let n = 0;
    for (const p of plan) if (p.ids.length) n += (await parentToolsService.inviteToShift(p.shiftId, p.ids)) ? p.ids.length : 0;
    return n;
  });
  const [skip, setSkip] = useState<Set<string>>(new Set());
  useEffect(() => setSkip(new Set()), [shiftIds]);
  const plan = (preview.data ?? []).map((s) => ({ shiftId: s.shiftId, ids: s.picks.map((p) => p.guardianId).filter((id) => !skip.has(`${s.shiftId}|${id}`)) }));
  const total = plan.reduce((n, p) => n + p.ids.length, 0);
  return (
    <ActionDialog
      open={shiftIds !== null}
      onClose={onClose}
      wide
      title={shiftIds?.length === 1 ? "Ask volunteers" : "Auto-match preview"}
      description="Matched on skill, when they're free and who has been asked least. Untick anyone you'd rather not ask; nothing changes until you send."
      confirm={total ? `Ask ${total} ${total === 1 ? "parent" : "parents"}` : "Ask"}
      disabled={!total}
      busy={invite.isPending}
      onConfirm={() => invite.mutate(plan, { onSuccess: (n) => { toast.success(`${n} parents asked. They'll get a message in the app.`); onClose(); }, onError: fail })}
    >
      <AsyncContent query={preview} compact skeleton={<Skeleton className="h-48 rounded-control" />} isEmpty={(d) => !d || !d.length} empty={{ title: "No open shifts", description: "Every shift has enough people." }}>
        {(d) => (
          <div className="max-h-[26rem] space-y-4 overflow-y-auto pr-1">
            {d.map((s) => (
              <section key={s.shiftId} className="space-y-2">
                <h3 className="text-sm font-semibold text-fg">
                  {s.role} <span className="font-normal text-fg-muted">· {s.eventTitle} · {s.open} open</span>
                </h3>
                {s.picks.length ? (
                  <ul className="space-y-1">
                    {s.picks.map((p) => {
                      const key = `${s.shiftId}|${p.guardianId}`;
                      const on = !skip.has(key);
                      return (
                        <li key={key}>
                          <label className={cn("flex cursor-pointer items-center gap-3 rounded-control border px-3 py-2 transition-colors duration-fast", on ? "border-primary/40 bg-primary-soft/40" : "border-border")}>
                            <input type="checkbox" className="h-4 w-4 accent-[hsl(var(--primary))]" checked={on} onChange={() => setSkip((cur) => { const next = new Set(cur); if (on) next.add(key); else next.delete(key); return next; })} />
                            <PersonAvatar name={p.parent.name} src={p.parent.photo ?? undefined} size="xs" />
                            <span className="min-w-0 flex-1 truncate text-sm text-fg">{p.parent.name}</span>
                            <span className="hidden truncate text-xs text-fg-muted sm:inline">{p.reasons.join(" · ")}</span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="text-xs text-fg-muted">Nobody free with a matching skill — try "Invite Volunteers" to find more.</p>
                )}
              </section>
            ))}
          </div>
        )}
      </AsyncContent>
    </ActionDialog>
  );
}

/** Mark who turned up; closing the shift credits their hours. */
function CheckInDialog({ shift, onClose }: { shift: ShiftRow | null; onClose: () => void }) {
  const checkIn = useToolWrite(({ s, g }: { s: string; g: string }) => parentToolsService.shiftCheckIn(s, g));
  const close = useToolWrite(parentToolsService.completeShift);
  return (
    <ActionDialog
      open={Boolean(shift)}
      onClose={onClose}
      title={shift ? `Check in: ${shift.role}` : "Check in"}
      description="Mark each volunteer as they arrive. Closing the shift adds their hours."
      confirm="Close shift"
      disabled={!shift?.checkedInGuardianIds.length || shift.status === "done"}
      busy={close.isPending}
      onConfirm={() => shift && close.mutate(shift.id, { onSuccess: () => { toast.success("Shift closed. Hours added."); onClose(); }, onError: fail })}
    >
      {shift && (
        <ul className="space-y-1.5">
          {shift.assigned.map((p) => {
            const inn = shift.checkedInGuardianIds.includes(p.id);
            return (
              <li key={p.id} className="flex items-center gap-3 rounded-control border border-border px-3 py-2">
                <PersonAvatar name={p.name} src={p.photo ?? undefined} size="xs" />
                <span className="min-w-0 flex-1 truncate text-sm text-fg">{p.name}</span>
                {inn ? (
                  <StatusChip tone="success"><Check className="h-3 w-3" aria-hidden /> Here</StatusChip>
                ) : (
                  <Button size="sm" variant="outline" shape="pill" disabled={checkIn.isPending || shift.status === "done"} onClick={() => checkIn.mutate({ s: shift.id, g: p.id }, { onError: fail })}>
                    Check in
                  </Button>
                )}
              </li>
            );
          })}
          {!shift.assigned.length && <li className="text-sm text-fg-muted">Nobody on this shift yet.</li>}
        </ul>
      )}
    </ActionDialog>
  );
}

export function ShiftsPanel({ data, onMatch }: { data: Overview; onMatch: (ids: string[]) => void }) {
  const format = useFormat();
  const [checking, setChecking] = useState<string | null>(null);
  const groups = useMemo(() => {
    const m = new Map<string, { title: string; date: string; location: string; shifts: ShiftRow[] }>();
    for (const s of data.shifts) {
      const g = m.get(s.eventId) ?? { title: s.eventTitle, date: s.date, location: s.location, shifts: [] };
      g.shifts.push(s);
      m.set(s.eventId, g);
    }
    // Events still needing work first, by date; finished ones at the end.
    const done = (g: { shifts: ShiftRow[] }) => (g.shifts.every((s) => s.status === "done") ? 1 : 0);
    return [...m.entries()].sort((a, b) => done(a[1]) - done(b[1]) || a[1].date.localeCompare(b[1].date));
  }, [data.shifts]);
  const open = data.shifts.filter((s) => s.status === "open");

  if (!groups.length) return <Card className="p-card"><EmptyState title="No volunteer shifts yet" description='Add a shift to an event with "+ Add Volunteer Shift".' /></Card>;
  return (
    <div className="space-y-grid">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-surface px-card py-3">
        <p className="text-sm text-fg">
          <span className="font-semibold tabular">{format.number(open.length)}</span> shifts still need people.
        </p>
        <Button size="sm" variant="outline" shape="pill" disabled={!open.length} onClick={() => onMatch(open.map((s) => s.id))}>
          <Sparkles aria-hidden />
          Auto-match preview
        </Button>
      </div>
      {groups.map(([id, g]) => (
        <Card key={id} title={g.title} subtitle={`${format.date(g.date, { style: "weekdayDate" })}${g.location ? ` · ${g.location}` : ""}`}>
          <ul className="divide-y divide-border">
            {g.shifts.map((s) => {
              const filled = s.assignedGuardianIds.length;
              return (
                <li key={s.id} className="grid items-center gap-3 py-3 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto_auto]">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-fg">
                      {s.role}
                      {s.skill && <StatusChip tone="neutral" className="ml-2 align-middle">{s.skill}</StatusChip>}
                    </p>
                    <p className="text-xs text-fg-muted">{s.hours} hours each</p>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-fg-muted">Assigned</span>
                      <span className={cn("font-semibold tabular", filled < s.needed ? "text-warning" : "text-fg")}>{filled} of {s.needed}</span>
                    </div>
                    <ProgressBar value={filled} max={s.needed} tone={filled >= s.needed ? "success" : "warning"} label={`${s.role}: ${filled} of ${s.needed} volunteers`} />
                  </div>
                  <AvatarGroup items={s.assigned.map((p) => ({ id: p.id, name: p.name, imageUrl: p.photo ?? undefined }))} size="sm" maxVisible={4} className="min-h-8" />
                  <div className="flex gap-1.5 md:justify-end">
                    {s.status === "done" ? (
                      <StatusChip tone="success">Done</StatusChip>
                    ) : (
                      <>
                        {filled < s.needed && (
                          <Button size="sm" variant="outline" shape="pill" onClick={() => onMatch([s.id])}>
                            <Users aria-hidden />
                            Ask volunteers
                          </Button>
                        )}
                        <Button size="sm" variant="ghost" shape="pill" disabled={!filled} onClick={() => setChecking(s.id)}>
                          <UserCheck aria-hidden />
                          Check-in
                        </Button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      ))}
      <CheckInDialog shift={data.shifts.find((s) => s.id === checking) ?? null} onClose={() => setChecking(null)} />
    </div>
  );
}

/* ── Skills ───────────────────────────────────────────────────────────── */

export function SkillsPanel({ data }: { data: Overview }) {
  const navigate = useNavigate();
  const [skill, setSkill] = useState<string | null>(data.skills[0]?.skill ?? null);
  const people = useParentsBySkill(skill);
  const top = data.skills[0]?.count ?? 1;
  return (
    <div className="grid gap-grid lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <Card title="Skills parents offer" subtitle={`${data.skills.length} skills`}>
        <ul className="space-y-1" aria-label="Skills">
          {data.skills.map((s) => (
            <li key={s.skill}>
              <button
                type="button"
                aria-pressed={skill === s.skill}
                onClick={() => setSkill(s.skill)}
                className={cn("grid w-full grid-cols-[minmax(0,10rem)_minmax(0,1fr)_2.5rem] items-center gap-3 rounded-control px-2 py-1.5 text-left transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60", skill === s.skill ? "bg-primary-soft" : "hover:bg-surface-muted")}
              >
                <span className="truncate text-sm text-fg">{s.skill}</span>
                <ProgressBar value={s.count} max={top} tone={skill === s.skill ? "brand" : "brand-light"} label={`${s.skill}: ${s.count} parents`} />
                <span className="text-right text-sm font-semibold tabular text-fg">{s.count}</span>
              </button>
            </li>
          ))}
        </ul>
      </Card>
      <Card
        title={skill ?? "Choose a skill"}
        subtitle={people.data ? `${people.data.length} parents` : undefined}
        wrapHeader
        actions={
          people.data?.length ? (
            <Button size="sm" shape="pill" permission="communication.create" onClick={() => navigate(commPaths.compose({ to: `people:${people.data!.map((p) => p.id).join(",")}`, title: `Would you share your ${skill?.toLowerCase()} skills with our students?`, body: "We're planning an event and would love your help. Please reply if you can join us." }))}>
              <CalendarPlus aria-hidden />
              Invite to an event
            </Button>
          ) : null
        }
      >
        {skill ? (
          <AsyncContent query={people} compact skeleton={<div className="space-y-2">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-10 rounded-control" />)}</div>} isEmpty={(d) => !d || !d.length} empty={{ title: "Nobody yet" }}>
            {(list) => (
              <ul className="max-h-[28rem] space-y-1 overflow-y-auto">
                {list.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 rounded-control px-2 py-1.5">
                    <PersonAvatar name={p.name} src={p.photo ?? undefined} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-fg">{p.name}</span>
                      <span className="block truncate text-xs text-fg-muted">{p.children.map((c) => `${c.firstName} · ${c.label}`).join(", ")}</span>
                    </span>
                    <span className="text-xs tabular text-fg-muted">{p.phone ?? ""}</span>
                  </li>
                ))}
              </ul>
            )}
          </AsyncContent>
        ) : (
          <EmptyState compact title="Choose a skill" description="See which parents offer it." />
        )}
      </Card>
    </div>
  );
}

/* ── Dialogs ──────────────────────────────────────────────────────────── */

export function AddShiftDialog({ open, onClose, data }: { open: boolean; onClose: () => void; data: Overview | undefined }) {
  const [eventId, setEventId] = useState("");
  const [role, setRole] = useState("");
  const [skill, setSkill] = useState("");
  const [needed, setNeeded] = useState("4");
  const [hours, setHours] = useState("3");
  const add = useToolWrite(parentToolsService.addShift);
  useEffect(() => {
    if (open) {
      setEventId(data?.events[0]?.id ?? "");
      setRole("");
      setSkill("");
      setNeeded("4");
      setHours("3");
    }
  }, [open, data]);
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title="Add a volunteer shift"
      description="A job at an event that parents can help with."
      confirm="Add shift"
      busy={add.isPending}
      disabled={!eventId || !role.trim()}
      onConfirm={() => add.mutate({ eventId, role, skill, needed: Number(needed), hours: Number(hours) }, { onSuccess: () => { toast.success("Shift added. Use \"Ask volunteers\" to fill it."); onClose(); }, onError: fail })}
    >
      <FormField label="Event">
        <PremiumSelect aria-label="Event" value={eventId} onChange={setEventId} placeholder="Choose an event" options={(data?.events ?? []).map((e) => ({ value: e.id, label: e.title }))} />
      </FormField>
      <FormField label="Job">
        <Input value={role} onChange={(e) => setRole(e.target.value)} placeholder="Registration desk" />
      </FormField>
      <FormField label="Skill needed" hint="Optional. Helps auto-match.">
        <PremiumSelect aria-label="Skill needed" value={skill} onChange={setSkill} options={[{ value: "", label: "Any" }, ...(data?.skills ?? []).map((s) => ({ value: s.skill, label: s.skill }))]} />
      </FormField>
      <div className="grid grid-cols-2 gap-3">
        <FormField label="People needed">
          <Input type="number" min={1} max={50} value={needed} onChange={(e) => setNeeded(e.target.value)} />
        </FormField>
        <FormField label="Hours">
          <Input type="number" min={1} max={12} step={0.5} value={hours} onChange={(e) => setHours(e.target.value)} />
        </FormField>
      </div>
    </ActionDialog>
  );
}
