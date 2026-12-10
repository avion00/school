import { useEffect, useState } from "react";
import { CalendarClock, Check, LogIn, MessageSquare, UserX, X } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import { STATUS_STYLE } from "@/components/parents/visits/statusStyle";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { ErrorState } from "@/components/ui/EmptyState";
import { FormField } from "@/components/ui/form-field";
import { Skeleton } from "@/components/ui/skeleton";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusChip } from "@/components/ui/StatusChip";
import { Textarea } from "@/components/ui/textarea";
import { useAppointment, useToolWrite } from "@/hooks/parents/useParentTools";
import { useFormat } from "@/hooks/useFormat";
import { parentToolsService, ROLE_LABEL } from "@/services/parentToolsService";

type Step = null | "complete" | "cancel";
const FOLLOW_UPS = [
  { value: "summary" as const, label: "Send summary" },
  { value: "meeting" as const, label: "Next meeting" },
  { value: "request" as const, label: "Request" },
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-fg-muted">{title}</h3>
      {children}
    </section>
  );
}

/** One appointment: the family at a glance, what it's about, and what happens next. */
export function AppointmentDrawer({ id, onClose, onMove }: { id: string | null; onClose: () => void; onMove: (a: { id: string; withStaffId: string | null; start: string; end: string; parentName: string }) => void }) {
  const format = useFormat();
  const q = useAppointment(id);
  const a = q.data;
  const [step, setStep] = useState<Step>(null);
  const [text, setText] = useState("");
  const [fuKind, setFuKind] = useState<"summary" | "meeting" | "request">("summary");
  const [fuText, setFuText] = useState("");
  useEffect(() => {
    setStep(null);
    setText("");
    setFuText("");
  }, [id]);

  const done = (msg: string) => () => {
    toast.success(msg);
    setStep(null);
    setText("");
  };
  const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : "Couldn't save.");
  const checkIn = useToolWrite(parentToolsService.checkIn);
  const complete = useToolWrite(({ id, outcome }: { id: string; outcome: string }) => parentToolsService.complete(id, outcome));
  const noShow = useToolWrite(parentToolsService.noShow);
  const cancel = useToolWrite(({ id, reason }: { id: string; reason: string }) => parentToolsService.cancel(id, reason));
  const follow = useToolWrite(({ id, kind, text }: { id: string; kind: "summary" | "meeting" | "request"; text: string }) => parentToolsService.followUp(id, kind, text));
  const busy = checkIn.isPending || complete.isPending || noShow.isPending || cancel.isPending;

  return (
    <Drawer
      open={Boolean(id)}
      onOpenChange={(o) => !o && onClose()}
      title={a ? a.parent.name : "Appointment"}
      description={a ? `${format.date(a.start.slice(0, 10), { style: "weekdayDate" })} · ${format.time(`${a.start}:00`)}–${format.time(`${a.end}:00`)} · ${a.hostName}` : undefined}
      widthClassName="max-w-lg"
      footer={
        a && (
          <div className="flex flex-wrap gap-2">
            {a.status === "confirmed" && (
              <>
                <Button shape="pill" className="flex-1" disabled={busy} onClick={() => checkIn.mutate(a.id, { onSuccess: done("Checked in. The host has been told."), onError: fail })}>
                  <LogIn aria-hidden />
                  Check in
                </Button>
                <Button variant="outline" shape="pill" onClick={() => onMove({ id: a.id, withStaffId: a.withStaffId, start: a.start, end: a.end, parentName: a.parent.name })}>
                  <CalendarClock aria-hidden />
                  Move
                </Button>
              </>
            )}
            {(a.status === "checked-in" || a.status === "confirmed") && (
              <Button variant={a.status === "checked-in" ? "default" : "outline"} shape="pill" className={a.status === "checked-in" ? "flex-1" : undefined} onClick={() => setStep("complete")}>
                <Check aria-hidden />
                Complete
              </Button>
            )}
            {a.status === "confirmed" && (
              <>
                <Button variant="ghost" shape="pill" disabled={busy} onClick={() => noShow.mutate(a.id, { onSuccess: done("Marked as a no-show."), onError: fail })}>
                  <UserX aria-hidden />
                  No-show
                </Button>
                <Button variant="ghost" shape="pill" className="text-danger" onClick={() => setStep("cancel")}>
                  <X aria-hidden />
                  Cancel
                </Button>
              </>
            )}
          </div>
        )
      }
    >
      <div className="space-y-6 p-5">
        {q.isPending ? (
          <div className="space-y-3">
            <Skeleton className="h-16 rounded-control" />
            <Skeleton className="h-32 rounded-control" />
          </div>
        ) : q.isError || !a ? (
          <ErrorState compact onRetry={() => void q.refetch()} />
        ) : (
          <>
            <div className="flex items-center gap-3">
              <PersonAvatar name={a.parent.name} src={a.parent.photo ?? undefined} size="lg" />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap gap-1.5">
                  <StatusChip tone={STATUS_STYLE[a.status].tone}>{STATUS_STYLE[a.status].label}</StatusChip>
                  <StatusChip tone="neutral">{ROLE_LABEL[a.role]}</StatusChip>
                  <StatusChip tone="neutral">{a.mode === "in-person" ? "In person" : a.mode === "phone" ? "Phone" : "Online"}</StatusChip>
                  {a.clash && <StatusChip tone="danger">Clashes</StatusChip>}
                </div>
                <p className="text-xs tabular text-fg-muted">{a.parent.phone ?? "No phone"}</p>
              </div>
            </div>

            <Section title="Purpose">
              <p className="text-sm text-fg">{a.purpose}</p>
              {a.link && (
                <a href={a.link} target="_blank" rel="noreferrer" className="text-sm font-medium text-primary hover:underline">
                  Join the online meeting
                </a>
              )}
              {a.notes && <p className="text-xs text-fg-muted">{a.notes}</p>}
            </Section>

            <Section title="Family at a glance">
              <ul className="space-y-2">
                {a.snapshot.map((s) => (
                  <li key={s.child.id} className="rounded-control border border-border p-3">
                    <Link to={`/students/${s.child.id}`} className="text-sm font-medium text-fg hover:text-primary hover:underline">
                      {s.child.name} <span className="font-normal text-fg-muted">· {s.child.label}</span>
                    </Link>
                    <dl className="mt-2 grid grid-cols-3 gap-2 text-xs">
                      <div>
                        <dt className="text-fg-muted">Attendance</dt>
                        <dd className={s.attendancePct < 75 ? "font-semibold text-danger" : "font-semibold text-fg"}>{format.percent(s.attendancePct)}</dd>
                      </div>
                      <div>
                        <dt className="text-fg-muted">Last result</dt>
                        <dd className="font-semibold text-fg">{s.result ? `${s.result.percentage}% · ${s.result.grade}` : "—"}</dd>
                      </div>
                      <div>
                        <dt className="text-fg-muted">Fees due</dt>
                        <dd className={s.duePaisa ? "font-semibold text-danger" : "font-semibold text-fg"}>{s.duePaisa ? format.money(s.duePaisa) : "None"}</dd>
                      </div>
                    </dl>
                  </li>
                ))}
              </ul>
            </Section>

            {step === "complete" && (
              <Section title="Outcome">
                <FormField label="What was agreed">
                  <Textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="Agreed a weekly reading plan; review again after the exam." autoFocus />
                </FormField>
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" size="sm" shape="pill" onClick={() => setStep(null)}>Back</Button>
                  <Button size="sm" shape="pill" disabled={!text.trim() || complete.isPending} onClick={() => complete.mutate({ id: a.id, outcome: text }, { onSuccess: done("Meeting recorded."), onError: fail })}>
                    Save outcome
                  </Button>
                </div>
              </Section>
            )}
            {step === "cancel" && (
              <Section title="Cancel">
                <FormField label="Message to the parent" hint="Leave empty for the standard message.">
                  <Textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="Sorry, the principal is called to a meeting. The office will call you to fix a new time." autoFocus />
                </FormField>
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" size="sm" shape="pill" onClick={() => setStep(null)}>Back</Button>
                  <Button variant="destructive" size="sm" shape="pill" disabled={cancel.isPending} onClick={() => cancel.mutate({ id: a.id, reason: text }, { onSuccess: done("Cancelled and the parent told."), onError: fail })}>
                    Cancel appointment
                  </Button>
                </div>
              </Section>
            )}

            {a.outcome && (
              <Section title="Outcome">
                <p className="rounded-control bg-surface-muted p-3 text-sm text-fg">{a.outcome}</p>
              </Section>
            )}

            {a.visitor && (
              <Section title="Visit">
                <p className="text-sm text-fg">
                  In at {format.time(a.visitor.checkInAt)}
                  {a.visitor.checkOutAt ? `, out at ${format.time(a.visitor.checkOutAt)}` : " · still inside"} · pass <span className="tabular">{a.visitor.passCode}</span>
                </p>
              </Section>
            )}

            {(a.status === "completed" || a.status === "checked-in") && (
              <Section title="Follow-ups">
                {a.followUps.length > 0 && (
                  <ul className="space-y-1.5">
                    {a.followUps.map((f) => (
                      <li key={f.id} className="rounded-control border border-border px-3 py-2 text-sm">
                        <span className="text-xs font-medium text-fg-muted">{FOLLOW_UPS.find((x) => x.value === f.kind)?.label} · {format.date(f.at)}</span>
                        <p className="text-fg">{f.text}</p>
                      </li>
                    ))}
                  </ul>
                )}
                <SegmentedControl options={FOLLOW_UPS} value={fuKind} onChange={setFuKind} ariaLabel="Follow-up type" semantics="radio" size="sm" />
                <Textarea rows={2} value={fuText} onChange={(e) => setFuText(e.target.value)} aria-label="Follow-up" placeholder={fuKind === "summary" ? "Thank you for coming in today. We agreed…" : fuKind === "meeting" ? "Meet again after the exam results" : "Office to issue a character certificate"} />
                <div className="flex justify-end">
                  <Button size="sm" variant="outline" shape="pill" disabled={!fuText.trim() || follow.isPending} onClick={() => follow.mutate({ id: a.id, kind: fuKind, text: fuText }, { onSuccess: () => { toast.success(fuKind === "summary" ? "Summary sent to the parent." : "Follow-up added."); setFuText(""); }, onError: fail })}>
                    <MessageSquare aria-hidden />
                    {fuKind === "summary" ? "Send summary" : "Add follow-up"}
                  </Button>
                </div>
              </Section>
            )}
          </>
        )}
      </div>
    </Drawer>
  );
}
