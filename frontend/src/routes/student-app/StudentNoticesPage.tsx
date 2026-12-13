/** Student app › Notices & Events (`/student/notices?tab=notices|calendar|events&event=`). */
import { useEffect, useMemo, useState } from "react";
import { BellRing, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Clock, FileText, Hourglass, MapPin, Megaphone, PartyPopper, Pin, ShieldCheck } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";

import { OfflineChip, PullToRefresh, StudentPageTitle } from "@/components/student/StudentBits";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Drawer } from "@/components/ui/drawer";
import { EmptyState } from "@/components/ui/EmptyState";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { useAcknowledgeNotice, useAgenda, useMarkNoticeRead, useRefreshStudentApp, useRsvp, useStudentContext, useStudentEvent, useStudentNotices } from "@/hooks/student/useStudentApp";
import { useFormat } from "@/hooks/useFormat";
import { useT } from "@/hooks/useT";
import { useSchoolNow } from "@/hooks/useSchoolNow";
import { isoDay, parseIsoDay } from "@/lib/dates";
import { openFile } from "@/lib/student/uploads";
import { cn } from "@/lib/utils";
import type { AgendaItem, StudentNotice } from "@/services/student/studentApp";

type Tab = "notices" | "calendar" | "events";
const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60";

const monthBounds = (month: string) => {
  const d = parseIsoDay(`${month}-01`);
  return { from: `${month}-01`, to: isoDay(new Date(d.getFullYear(), d.getMonth() + 1, 0)) };
};
const shiftMonth = (month: string, by: number) => {
  const d = parseIsoDay(`${month}-01`);
  return isoDay(new Date(d.getFullYear(), d.getMonth() + by, 1)).slice(0, 7);
};

/* ── Notices ──────────────────────────────────────────────────────────── */

function NoticeRow({ n, onOpen }: { n: StudentNotice; onOpen: () => void }) {
  const format = useFormat();
  return (
    <button type="button" onClick={onOpen} className={cn("flex w-full items-start gap-3 rounded-card border border-border/60 bg-card p-4 text-left shadow-card", focusRing)}>
      <span className={cn("mt-1.5 h-2.5 w-2.5 shrink-0 rounded-pill", n.read ? "bg-transparent" : "bg-primary")} aria-hidden />
      <span className="min-w-0 flex-1 space-y-1">
        <span className="flex flex-wrap items-center gap-1.5">
          {n.pinned && (
            <StatusChip tone="brand" size="sm">
              <Pin aria-hidden className="h-3 w-3" /> Pinned
            </StatusChip>
          )}
          {n.isNew && <StatusChip tone="info" size="sm">New</StatusChip>}
          {n.requireAck && !n.acknowledged && <StatusChip tone="warning" size="sm">Please confirm</StatusChip>}
        </span>
        <span className={cn("block text-base text-fg", n.read ? "font-medium" : "font-semibold")}>
          {n.title}
          {!n.read && <span className="sr-only"> (unread)</span>}
        </span>
        <span className="line-clamp-2 block text-sm text-fg-muted">{n.body}</span>
        <span className="block text-xs text-fg-muted">
          {format.relative(n.publishAt)}
          {(n.attachments?.length ?? 0) > 0 ? ` · ${n.attachments.length} ${n.attachments.length === 1 ? "file" : "files"}` : ""}
        </span>
      </span>
    </button>
  );
}

function NoticeSheet({ n, onClose }: { n: StudentNotice | null; onClose: () => void }) {
  const format = useFormat();
  const markRead = useMarkNoticeRead();
  const ack = useAcknowledgeNotice();
  useEffect(() => {
    if (n && !n.read) markRead(n.id);
  }, [n, markRead]);
  return (
    <Drawer open={!!n} onOpenChange={(o) => !o && onClose()} side="bottom" title={n?.title ?? "Notice"} description={n ? format.dateTime(n.publishAt) : undefined}>
      {n && (
        <div className="space-y-4">
          <p className="whitespace-pre-wrap text-base leading-relaxed text-fg">{n.body}</p>
          {(n.attachments?.length ?? 0) > 0 && (
            <ul className="space-y-2">
              {n.attachments.map((a) => (
                <li key={a.id}>
                  <button type="button" onClick={() => openFile({ ...a, type: "application/pdf", url: null })} className={cn("flex min-h-12 w-full items-center gap-3 rounded-tile border border-border/60 px-3 text-left text-sm font-medium text-fg hover:bg-muted", focusRing)}>
                    <FileText aria-hidden className="h-5 w-5 text-primary" /> {a.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {n.requireAck &&
            (n.acknowledged ? (
              <p className="flex items-center gap-2 text-sm font-medium text-success">
                <CheckCircle2 className="h-5 w-5" /> You confirmed you've read this
              </p>
            ) : (
              <Button
                variant="primary"
                size="lg"
                className="h-12 w-full"
                disabled={ack.isPending}
                onClick={() => ack.mutate(n.id, { onSuccess: () => toast.success("Thanks, the school knows you've read it."), onError: (e) => toast.error(e instanceof Error ? e.message : "Try again.") })}
              >
                I've read this
              </Button>
            ))}
        </div>
      )}
    </Drawer>
  );
}

/* ── Calendar ─────────────────────────────────────────────────────────── */

const KIND_TONE = { event: "info", exam: "warning", holiday: "neutral" } as const;
const KIND_WORD = { event: "Event", exam: "Exam", holiday: "Holiday" } as const;

function AgendaList({ items, onOpen, empty }: { items: AgendaItem[]; onOpen: (id: string) => void; empty: string }) {
  const format = useFormat();
  if (!items.length) return <EmptyState compact icon={CalendarDays} title={empty} />;
  const byDay = new Map<string, AgendaItem[]>();
  for (const i of items) byDay.set(i.start, [...(byDay.get(i.start) ?? []), i]);
  return (
    <ol className="space-y-3">
      {[...byDay.entries()].map(([day, list]) => (
        <li key={day} className="flex gap-3">
          <div className="w-14 shrink-0 text-center">
            <p className="text-[11px] font-semibold uppercase text-fg-muted">{format.date(day, { style: "weekday" })}</p>
            <p className="text-xl font-bold tabular-nums text-fg">{format.date(day, { style: "day" })}</p>
          </div>
          <ul className="min-w-0 flex-1 space-y-2">
            {list.map((i) => {
              const body = (
                <>
                  <span className="flex flex-wrap items-center gap-1.5">
                    <StatusChip tone={KIND_TONE[i.kind]} size="sm">
                      {KIND_WORD[i.kind]}
                    </StatusChip>
                    {i.end !== i.start && <span className="text-xs text-fg-muted">until {format.date(i.end, { style: "weekdayDay" })}</span>}
                  </span>
                  <span className="mt-1 block text-sm font-semibold text-fg">{i.title}</span>
                  {(i.startTime || i.location) && (
                    <span className="block text-xs text-fg-muted">
                      {i.startTime ? format.slot(i.startTime) : ""}
                      {i.startTime && i.location ? " · " : ""}
                      {i.location}
                    </span>
                  )}
                </>
              );
              return (
                <li key={i.id}>
                  {i.kind === "event" ? (
                    <button type="button" onClick={() => onOpen(i.id)} className={cn("block w-full rounded-tile border border-border/60 bg-card p-3 text-left hover:bg-muted", focusRing)}>
                      {body}
                    </button>
                  ) : (
                    <div className={cn("rounded-tile border border-border/60 p-3", i.kind === "holiday" ? "bg-muted/60" : "bg-card")}>{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </li>
      ))}
    </ol>
  );
}

function EventSheet({ eventId, onClose }: { eventId: string | null; onClose: () => void }) {
  const format = useFormat();
  const q = useStudentEvent(eventId);
  const rsvp = useRsvp(eventId ?? "");
  const e = q.data ?? null;
  return (
    <Drawer open={!!eventId} onOpenChange={(o) => !o && onClose()} side="bottom" title={e?.title ?? "Event"} description={e ? format.dateRange(e.start, e.end, { withYear: true }) : undefined}>
      {!e ? (
        q.isLoading ? <Skeleton className="h-40 w-full rounded-card" /> : <EmptyState compact icon={CalendarDays} title="This event isn't available" />
      ) : (
        <div className="space-y-4">
          <div className="space-y-1.5 text-sm text-fg">
            {e.startTime && (
              <p className="flex items-center gap-2">
                <Clock aria-hidden className="h-4 w-4 text-fg-muted" /> {e.endTime ? format.timeRange(e.startTime, e.endTime) : format.slot(e.startTime)}
              </p>
            )}
            {e.location && (
              <p className="flex items-center gap-2">
                <MapPin aria-hidden className="h-4 w-4 text-fg-muted" /> {e.location}
              </p>
            )}
            <p className="text-fg-muted">
              {e.status === "past" ? "This event is over." : e.status === "today" ? "Today!" : `In ${e.daysLeft} ${e.daysLeft === 1 ? "day" : "days"}`}
              {e.organiser ? ` · ${e.organiser}` : ""}
            </p>
          </div>
          {e.description && <p className="whitespace-pre-wrap text-base leading-relaxed text-fg">{e.description}</p>}
          {e.consent && (
            <StatusChip tone={e.consent === "given" ? "success" : "warning"} size="md">
              {e.consent === "given" ? <ShieldCheck aria-hidden className="h-4 w-4" /> : <Hourglass aria-hidden className="h-4 w-4" />}
              {e.consent === "given" ? "Permission given ✓" : "Waiting for parent's permission"}
            </StatusChip>
          )}
          {e.rsvpEnabled && (
            <div className="space-y-2">
              <p className="text-sm font-semibold text-fg">Are you going?</p>
              <SegmentedControl
                ariaLabel="Are you going?"
                size="md"
                className="w-full"
                value={e.myRsvp ?? ""}
                onChange={(v) => rsvp.mutate(v as "going" | "not-going", { onError: (err) => toast.error(err instanceof Error ? err.message : "Try again.") })}
                options={[
                  { value: "going", label: "Going" },
                  { value: "not-going", label: "Not going" },
                ]}
              />
            </div>
          )}
          {e.reminders.length > 0 && (
            <div className="space-y-1">
              <p className="text-sm font-semibold text-fg">Reminders</p>
              {e.reminders.map((r) => (
                <p key={r.label + r.at} className="flex items-center gap-2 text-sm text-fg-muted">
                  <BellRing aria-hidden className="h-4 w-4" /> {r.label}
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </Drawer>
  );
}

/* ── Page ─────────────────────────────────────────────────────────────── */

export function StudentNoticesPage() {
  const t = useT();
  const ctx = useStudentContext();
  const format = useFormat();
  const now = useSchoolNow(60_000);
  const today = isoDay(now);
  const [params, setParams] = useSearchParams();
  const tab = (params.get("tab") as Tab) || "notices";
  const eventId = params.get("event");
  const month = params.get("month") ?? today.slice(0, 7);
  const notices = useStudentNotices(ctx.features.notices);
  const refresh = useRefreshStudentApp();
  const [openNotice, setOpenNotice] = useState<string | null>(null);
  const range = tab === "calendar" ? monthBounds(month) : { from: today, to: isoDay(new Date(now.getFullYear(), now.getMonth() + 4, now.getDate())) };
  const agenda = useAgenda(range.from, range.to);

  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
  };
  const list = useMemo(() => notices.data ?? [], [notices.data]);
  const notice = list.find((n) => n.id === openNotice) ?? null;
  const events = (agenda.data ?? []).filter((i) => i.kind === "event");

  return (
    <PullToRefresh onRefresh={refresh}>
      <div className="space-y-4">
        <StudentPageTitle title={t("student.noticesEvents")} aside={<OfflineChip show={notices.fromCache} />} />
        <SegmentedControl
          ariaLabel="Show"
          size="md"
          className="w-full"
          value={tab}
          onChange={(v) => set({ tab: v === "notices" ? null : v, month: null })}
          options={[
            { value: "notices", label: `Notices${list.some((n) => !n.read) ? ` · ${list.filter((n) => !n.read).length}` : ""}` },
            { value: "calendar", label: "Calendar" },
            { value: "events", label: "Events" },
          ]}
        />

        {tab === "notices" &&
          (notices.data === undefined ? (
            <Skeleton className="h-64 w-full rounded-card" />
          ) : list.length === 0 ? (
            <EmptyState icon={Megaphone} title="No notices right now" description="Notices from your school will appear here." />
          ) : (
            <ul className="space-y-2.5">
              {list.map((n) => (
                <li key={n.id}>
                  <NoticeRow n={n} onOpen={() => setOpenNotice(n.id)} />
                </li>
              ))}
            </ul>
          ))}

        {tab === "calendar" && (
          <Card className="space-y-3 p-card">
            <div className="flex items-center justify-between gap-2">
              <Button variant="ghost" size="icon" className="h-11 w-11" aria-label="Previous month" onClick={() => set({ month: shiftMonth(month, -1) })}>
                <ChevronLeft className="h-5 w-5" />
              </Button>
              <h2 className="text-base font-semibold text-fg">{format.month(month, { style: "monthYearLong" })}</h2>
              <Button variant="ghost" size="icon" className="h-11 w-11" aria-label="Next month" onClick={() => set({ month: shiftMonth(month, 1) })}>
                <ChevronRight className="h-5 w-5" />
              </Button>
            </div>
            {agenda.data === undefined ? <Skeleton className="h-48 w-full rounded-card" /> : <AgendaList items={agenda.data} onOpen={(id) => set({ event: id })} empty="Nothing on the calendar this month" />}
          </Card>
        )}

        {tab === "events" &&
          (agenda.data === undefined ? (
            <Skeleton className="h-48 w-full rounded-card" />
          ) : events.length === 0 ? (
            <EmptyState icon={PartyPopper} title="No events coming up" description="School events for your class will show here." />
          ) : (
            <AgendaList items={events} onOpen={(id) => set({ event: id })} empty="No events coming up" />
          ))}
      </div>
      <NoticeSheet n={notice} onClose={() => setOpenNotice(null)} />
      <EventSheet eventId={eventId} onClose={() => set({ event: null })} />
    </PullToRefresh>
  );
}
