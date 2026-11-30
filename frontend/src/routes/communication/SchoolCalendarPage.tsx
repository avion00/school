import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarDays, ChevronLeft, ChevronRight, Filter, Plus, Printer, RefreshCw, Sparkles, Users } from "lucide-react";

import { AgendaView, MonthGrid, WeekView } from "@/components/communication/calendar/CalendarViews";
import { EventDialog, SyncDialog } from "@/components/communication/calendar/EventDialogs";
import { CommPage } from "@/components/communication/CommPage";
import { EVENT_CATEGORY, commPaths, dayDate, fmtCount, monthShort, shortDate } from "@/components/communication/meta";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import { ListSkeleton } from "@/components/ui/ListItem";
import { MonthCalendar } from "@/components/ui/MonthCalendar";
import { PrintSheet } from "@/components/print/PrintSheet";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useCalendar, useCommNow, useEventConflicts, useUpcoming } from "@/hooks/communication/useCommunication";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { usePrint } from "@/hooks/usePrint";
import { useUrlState } from "@/hooks/useUrlState";
import { mondayOf, monthWeeks } from "@/lib/communication/calendar";
import { addDays } from "@/lib/communication/time";
import { parseIsoDay } from "@/lib/dates";
import { panelSwap, stepSlide } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { EventConflict } from "@/types/ai";
import type { EventCategory } from "@/types/communication";
import { schoolName } from "@/services/branding";
import { formatDate } from "@/lib/format";

type View = "month" | "week" | "agenda";
const CATEGORIES = Object.keys(EVENT_CATEGORY) as EventCategory[];
const AUDIENCE = [
  { value: "all", label: "All" },
  { value: "parents", label: "Parents" },
  { value: "teachers", label: "Teachers" },
  { value: "students", label: "Class (students)" },
] as const;

const monthLabel = (iso: string) => formatDate(parseIsoDay(iso.slice(0, 10)), { style: "monthYearLong" });
const addMonths = (iso: string, n: number) => {
  const d = parseIsoDay(`${iso.slice(0, 7)}-01`);
  d.setMonth(d.getMonth() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
};

/** Communication › Calendar: events, exams, holidays and meetings in one place. */
export function SchoolCalendarPage() {
  const now = useCommNow();
  const today = now.slice(0, 10);
  const phone = useMediaQuery("(max-width: 767px)");
  const [url, setUrl] = useUrlState({ view: "", date: "", cats: "", aud: "all", bs: "", create: "" });
  const view = ((url.view || (phone ? "agenda" : "month")) as View);
  const anchor = url.date || today;
  const month = anchor.slice(0, 7);
  const cats = url.cats ? (url.cats.split(",") as EventCategory[]) : CATEGORIES;
  const showBs = url.bs === "1";
  const [dir, setDir] = useState<1 | -1>(1);
  const [creating, setCreating] = useState<string | null>(url.create ? today : null);
  const [syncing, setSyncing] = useState(false);
  const [review, setReview] = useState<EventConflict | null>(null);
  const { printing, print } = usePrint();

  useEffect(() => {
    if (url.create) setUrl({ create: "" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The visible range: whole weeks of the month, the week, or 60 days of agenda.
  const range = useMemo(() => {
    if (view === "week") return { from: mondayOf(anchor), to: addDays(mondayOf(anchor), 6) };
    if (view === "agenda") return { from: anchor, to: addDays(anchor, 60) };
    const weeks = monthWeeks(month);
    return { from: weeks[0][0], to: weeks[weeks.length - 1][6] };
  }, [view, anchor, month]);

  const query = useCalendar({ ...range, categories: cats, audience: url.aud as "all" });
  const upcoming = useUpcoming(5);
  const conflicts = useEventConflicts(query.data?.map((i) => ({ id: i.id, title: i.title, category: i.category, start: i.start, end: i.end })));
  const conflict = conflicts.data?.[0] ?? null;

  const step = (d: 1 | -1, focus?: string) => {
    setDir(d);
    if (view === "month") setUrl({ date: focus ?? addMonths(anchor, d) });
    else setUrl({ date: addDays(anchor, d * (view === "week" ? 7 : 30)) });
  };
  const toggleCat = (c: EventCategory, on: boolean) => {
    const next = on ? [...new Set([...cats, c])] : cats.filter((x) => x !== c);
    setUrl({ cats: next.length === CATEGORIES.length ? "" : next.join(",") || "none" });
  };
  const periodLabel = view === "week" ? `${shortDate(range.from)} – ${shortDate(range.to)}` : view === "agenda" ? `From ${shortDate(anchor)}` : monthLabel(anchor);

  return (
    <CommPage
      crumbs={[{ label: "Calendar" }]}
      title="School Calendar"
      description="Events, exams, holidays and meetings — one calendar for everyone."
      actions={
        <>
          <SegmentedControl ariaLabel="Calendar view" size="md" value={view} onChange={(v) => setUrl({ view: v })} options={[{ value: "month", label: "Month" }, { value: "week", label: "Week" }, { value: "agenda", label: "Agenda" }]} />
          <div className="flex items-center gap-1 rounded-pill border border-border bg-surface px-1">
            <IconButton icon={ChevronLeft} label="Previous" size="sm" onClick={() => step(-1)} />
            <span className="min-w-[9rem] text-center text-sm font-semibold text-fg" aria-live="polite">
              {periodLabel}
            </span>
            <IconButton icon={ChevronRight} label="Next" size="sm" onClick={() => step(1)} />
          </div>
          <Button variant="outline-primary" shape="pill" size="lg" onClick={() => setSyncing(true)}>
            <RefreshCw aria-hidden />
            Sync to Google/Phone
          </Button>
          <Button permission="communication.create" shape="pill" size="lg" onClick={() => setCreating(anchor)}>
            <Plus aria-hidden />
            Create Event
          </Button>
        </>
      }
    >
      <div className="grid gap-grid lg:grid-cols-[15rem_minmax(0,1fr)] 2xl:grid-cols-[15rem_minmax(0,1fr)_19rem]">
        {/* ── Filters ── */}
        <div className="space-y-grid">
          <Card title="Categories" icon={Filter}>
            <ul className="space-y-2.5">
              {CATEGORIES.map((c) => (
                <li key={c}>
                  <label className="flex items-center gap-3 text-sm text-fg">
                    <span className={cn("h-2.5 w-2.5 rounded-pill", EVENT_CATEGORY[c].dot)} aria-hidden />
                    <Checkbox checked={cats.includes(c)} onCheckedChange={(v) => toggleCat(c, v === true)} />
                    {EVENT_CATEGORY[c].label}
                  </label>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Audience" icon={Users}>
            <SegmentedControl ariaLabel="Audience" semantics="radio" variant="pills" size="sm" value={url.aud} onChange={(v) => setUrl({ aud: v })} options={AUDIENCE.map((a) => ({ value: a.value, label: a.label }))} />
          </Card>
          <Card title={monthLabel(anchor)} icon={CalendarDays}>
            <MonthCalendar month={parseIsoDay(`${month}-01`)} days={{}} today={today} weekStartsOn={1} mini selected={anchor} onSelect={(d) => setUrl({ date: d })} />
            <label className="mt-4 flex items-start gap-3 text-sm text-fg">
              <Switch checked={showBs} onCheckedChange={(v) => setUrl({ bs: v ? "1" : "" })} aria-label="Show BS dates" />
              <span>
                Show BS dates
                <span lang="ne" className="block text-xs text-fg-muted">
                  नेपाली मिति पनि देखाउनुहोस्
                </span>
              </span>
            </label>
          </Card>
        </div>

        {/* ── Calendar ── */}
        <Card className="min-w-0 p-card">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <IconButton icon={ChevronLeft} label="Previous" size="sm" variant="outline" onClick={() => step(-1)} />
            <IconButton icon={ChevronRight} label="Next" size="sm" variant="outline" onClick={() => step(1)} />
            <h2 className="text-xl font-semibold text-fg">{periodLabel}</h2>
            <Button variant="soft" shape="pill" size="sm" className="ml-auto" onClick={() => setUrl({ date: "" })} disabled={!url.date}>
              Today
            </Button>
            {view === "month" && <IconButton icon={Printer} label="Print this month (A4 landscape)" size="sm" variant="outline" onClick={print} />}
          </div>
          <AsyncContent query={query} skeleton={<Skeleton className="h-[34rem] w-full rounded-tile" />} isEmpty={() => false}>
            {(items) => (
              <AnimatePresence mode="wait" initial={false} custom={dir}>
                <motion.div key={`${view}-${view === "month" ? month : range.from}`} custom={dir} variants={view === "month" ? stepSlide : panelSwap} initial={view === "month" ? "enter" : "hidden"} animate={view === "month" ? "center" : "show"} exit="exit">
                  {view === "month" && (
                    <MonthGrid
                      month={month}
                      items={items}
                      today={today}
                      selected={anchor}
                      showBs={showBs}
                      onSelect={(d) => setUrl({ date: d })}
                      onAdd={(d) => setCreating(d)}
                      onMonthStep={(d, focus) => step(d, focus)}
                    />
                  )}
                  {view === "week" && <WeekView anchor={anchor} items={items} today={today} showBs={showBs} onAdd={(d) => setCreating(d)} />}
                  {view === "agenda" && <AgendaView from={anchor} items={items} showBs={showBs} />}
                </motion.div>
              </AnimatePresence>
            )}
          </AsyncContent>
        </Card>

        {/* ── Coming up ── */}
        <div className="space-y-grid lg:col-span-2 2xl:col-span-1">
          <Card
            title="Coming Up"
            icon={CalendarDays}
            actions={
              <Button variant="link" size="sm" onClick={() => setUrl({ view: "agenda", date: "" })}>
                View All
              </Button>
            }
          >
            <AsyncContent query={upcoming} compact skeleton={<ListSkeleton rows={4} />}>
              {(list) => (
                <ul className="divide-y divide-border">
                  {list.map((e) => (
                    <li key={e.id}>
                      <Link to={e.holidayId ? commPaths.holidays() : commPaths.event(e.id)} className="flex items-start gap-3 rounded-control py-3 hover:bg-surface-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
                        <span className={cn("grid w-14 shrink-0 place-items-center rounded-tile py-1.5", e.holidayId ? "bg-hatch" : EVENT_CATEGORY[e.category].soft)}>
                          <span className="text-xl font-semibold leading-none tabular text-fg">{e.start.slice(8)}</span>
                          <span className="text-2xs font-medium uppercase text-fg-muted">{monthShort(e.start)}</span>
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2 font-semibold text-fg">
                            <span className={cn("h-2 w-2 shrink-0 rounded-pill", EVENT_CATEGORY[e.category].dot)} aria-hidden />
                            <span className="truncate">{e.title}</span>
                          </span>
                          <span className="block text-xs text-fg-muted">{e.holidayId ? "All" : e.audienceLabel}</span>
                          {(e.rsvpGoing ?? 0) > 0 && <span className="block text-xs font-medium text-fg">{fmtCount(e.rsvpGoing ?? 0)} RSVP</span>}
                          {e.expected && <span className="block text-xs font-medium text-fg">{fmtCount(e.expected)} expected</span>}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </AsyncContent>
          </Card>
          {conflict && (
            <Card variant="ai" className="p-card">
              <div className="flex items-start gap-3">
                <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-ai" aria-hidden />
                <p className="text-sm text-fg">
                  <strong className="font-semibold">Conflict:</strong> {conflict.text}
                </p>
              </div>
              <Button variant="ai-outline" shape="pill" size="sm" className="mt-3 w-full" onClick={() => setReview(conflict)}>
                Review
              </Button>
            </Card>
          )}
        </div>
      </div>

      <EventDialog open={creating !== null} onOpenChange={(o) => !o && setCreating(null)} date={creating ?? undefined} />
      <SyncDialog open={syncing} onOpenChange={setSyncing} />
      {printing && query.data && (
        <PrintSheet title={`School Calendar — ${monthLabel(anchor)}`}>
          <div className="print-landscape space-y-2 p-2">
            <h1 className="text-xl font-semibold">{schoolName()} · {monthLabel(anchor)}</h1>
            <MonthGrid month={month} items={query.data} today={today} selected="" showBs={showBs} onSelect={() => undefined} onAdd={() => undefined} onMonthStep={() => undefined} />
          </div>
        </PrintSheet>
      )}
      <Dialog open={!!review} onOpenChange={(o) => !o && setReview(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Review conflict</DialogTitle>
            <DialogDescription>{review?.suggestion} Nothing moves until you edit an event.</DialogDescription>
          </DialogHeader>
          <ul className="space-y-2">
            {review?.eventIds.map((id) => {
              const e = query.data?.find((x) => x.id === id);
              return (
                e && (
                  <li key={id} className="flex items-center gap-3 rounded-tile border border-border p-3">
                    <span className={cn("h-2.5 w-2.5 rounded-pill", EVENT_CATEGORY[e.category].dot)} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-fg">{e.title}</span>
                      <span className="block text-xs text-fg-muted">
                        {dayDate(e.start)}
                        {e.end !== e.start && ` – ${dayDate(e.end)}`}
                      </span>
                    </span>
                    <Button asChild size="sm" shape="pill" variant="outline">
                      <Link to={commPaths.event(id)}>Open</Link>
                    </Button>
                  </li>
                )
              );
            })}
          </ul>
          <DialogFooter>
            <Button shape="pill" onClick={() => setReview(null)}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </CommPage>
  );
}
