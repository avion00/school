import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarDays, ChevronLeft, ChevronRight, List, Plus, Printer, RefreshCw, Sparkles } from "lucide-react";

import { AgendaView } from "@/components/communication/calendar/CalendarViews";
import { EventDialog, SyncDialog } from "@/components/communication/calendar/EventDialogs";
import { NepaliMonthGrid } from "@/components/communication/calendar/NepaliMonthGrid";
import { CommPage } from "@/components/communication/CommPage";
import { EVENT_CATEGORY, commPaths, dayDate, fmtCount, monthShort, shortDate } from "@/components/communication/meta";
import { useCan } from "@/components/access/useAccess";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import { ListSkeleton } from "@/components/ui/ListItem";
import { PrintSheet } from "@/components/print/PrintSheet";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { useCalendar, useCommNow, useEventConflicts, useUpcoming } from "@/hooks/communication/useCommunication";
import { usePrint } from "@/hooks/usePrint";
import { useUrlState } from "@/hooks/useUrlState";
import { bsMonthWeeks } from "@/lib/communication/bs";
import { addDays } from "@/lib/communication/time";
import { adMonthName } from "@/lib/format/date";
import { panelSwap, stepSlide } from "@/lib/motion";
import { BS_LAST_YEAR, BS_MONTH_NAMES, BS_MONTH_NAMES_NE, adToBs, bsMonthLength, bsToAd, toNepaliDigits } from "@/lib/settings/calendar";
import { cn } from "@/lib/utils";
import type { EventConflict } from "@/types/ai";
import type { EventCategory } from "@/types/communication";
import type { CalendarItem } from "@/services/calendarService";
import { schoolName } from "@/services/branding";

type View = "month" | "agenda";
const CATEGORIES = Object.keys(EVENT_CATEGORY) as EventCategory[];
const AUDIENCE = [
  { value: "all", label: "All" },
  { value: "parents", label: "Parents" },
  { value: "teachers", label: "Teachers" },
  { value: "students", label: "Students" },
] as const;

/** "Nov/Dec 2026" — the AD months a BS month spans. */
function adSpan(from: string, to: string) {
  const m = (iso: string) => adMonthName(Number(iso.slice(5, 7)) - 1, "en", true);
  const y = (iso: string) => iso.slice(0, 4);
  if (y(from) !== y(to)) return `${m(from)} ${y(from)}/${m(to)} ${y(to)}`;
  return `${m(from)}/${m(to)} ${y(to)}`;
}

/** Communication › Calendar: a Nepali (BS) month with festivals, holidays and the school's events. */
export function SchoolCalendarPage() {
  const now = useCommNow();
  const today = now.slice(0, 10);
  const [url, setUrl] = useUrlState({ view: "", date: "", cats: "", aud: "all", create: "" });
  const view: View = url.view === "agenda" ? "agenda" : "month";
  const anchor = url.date || today;
  const bs = adToBs(anchor) ?? adToBs(today) ?? { year: BS_LAST_YEAR, month: 0, day: 1, monthName: "Baisakh" };
  const cats = url.cats ? (url.cats.split(",") as EventCategory[]) : CATEGORIES;
  const [dir, setDir] = useState<1 | -1>(1);
  const [creating, setCreating] = useState<string | null>(url.create ? today : null);
  const [syncing, setSyncing] = useState(false);
  const [review, setReview] = useState<EventConflict | null>(null);
  const { printing, print } = usePrint();
  const canCreate = useCan("communication.create");

  useEffect(() => {
    if (url.create) setUrl({ create: "" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const weeks = useMemo(() => bsMonthWeeks(bs.year, bs.month), [bs.year, bs.month]);
  const first = bsToAd(bs.year, bs.month, 1) ?? anchor;
  const last = addDays(first, (bsMonthLength(bs.year, bs.month) ?? 30) - 1);
  const range = useMemo(
    () => (view === "agenda" ? { from: anchor, to: addDays(anchor, 60) } : { from: weeks[0]?.[0] ?? first, to: weeks[weeks.length - 1]?.[6] ?? last }),
    [view, anchor, weeks, first, last],
  );

  const query = useCalendar({ ...range, categories: cats, audience: url.aud as "all" });
  const upcoming = useUpcoming(5);
  const conflicts = useEventConflicts(query.data?.map((i) => ({ id: i.id, title: i.title, category: i.category, start: i.start, end: i.end })));
  const conflict = conflicts.data?.[0] ?? null;

  /** Moves a BS month (or lands on `focus`). */
  const step = (d: 1 | -1, focus?: string) => {
    setDir(d);
    if (focus) return setUrl({ date: focus === today ? "" : focus });
    const m = bs.month + d;
    const y = bs.year + Math.floor(m / 12);
    const next = bsToAd(y, ((m % 12) + 12) % 12, 1);
    if (next) setUrl({ date: next });
  };
  const toggleCat = (c: EventCategory, on: boolean) => {
    const next = on ? [...new Set([...cats, c])] : cats.filter((x) => x !== c);
    setUrl({ cats: next.length === CATEGORIES.length ? "" : next.join(",") || "none" });
  };
  const titleNe = `${BS_MONTH_NAMES_NE[bs.month]} ${toNepaliDigits(bs.year)}`;
  const titleEn = `${BS_MONTH_NAMES[bs.month]} · ${adSpan(first, last)}`;
  const onThisMonth = !url.date || (adToBs(today)?.month === bs.month && adToBs(today)?.year === bs.year);

  const grid = (items: CalendarItem[], printed = false) => (
    <NepaliMonthGrid
      year={bs.year}
      month={bs.month}
      items={items}
      today={today}
      selected={anchor}
      print={printed}
      onSelect={(d) => setUrl({ date: d === today ? "" : d })}
      onAdd={printed || !canCreate ? undefined : (d) => setCreating(d)}
      onMonthStep={(d, focus) => step(d, focus)}
    />
  );

  return (
    <CommPage
      crumbs={[{ label: "Calendar" }]}
      title="School Calendar"
      description="Events, exams, holidays and festivals — one calendar for everyone."
      actions={
        <>
          <Button variant="outline" shape="pill" size="lg" onClick={() => setSyncing(true)} title="Sync to Google Calendar or your phone">
            <RefreshCw aria-hidden />
            Sync
          </Button>
          <Button permission="communication.create" shape="pill" size="lg" onClick={() => setCreating(anchor)}>
            <Plus aria-hidden />
            Create Event
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-grid xl:grid-cols-[minmax(0,1fr)_20rem]">
        {/* ── Calendar ── */}
        <Card className="min-w-0 overflow-hidden">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-card pb-4 pt-card">
            <div className="min-w-0" aria-live="polite">
              <h2 lang="ne" className="text-2xl font-bold leading-tight tracking-tight text-fg">
                {view === "agenda" ? "आगामी कार्यक्रम" : titleNe}
              </h2>
              <p className="text-sm text-fg-muted">{view === "agenda" ? `From ${shortDate(anchor)}` : titleEn}</p>
            </div>
            <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
              <SegmentedControl
                ariaLabel="Calendar view"
                size="sm"
                value={view}
                onChange={(v) => setUrl({ view: v === "month" ? "" : v })}
                options={[
                  { value: "month", label: "Month", icon: CalendarDays },
                  { value: "agenda", label: "List", icon: List },
                ]}
              />
              {view === "month" && <IconButton icon={Printer} label="Print this month" size="sm" variant="outline" onClick={print} />}
              <Button lang="ne" size="sm" variant={onThisMonth ? "outline" : "danger"} className="rounded-none px-3 font-semibold" onClick={() => setUrl({ date: "" })} title="Today">
                आज
              </Button>
              {view === "month" && (
                <>
                  <IconButton icon={ChevronLeft} label="Previous month" size="sm" variant="outline" onClick={() => step(-1)} />
                  <IconButton icon={ChevronRight} label="Next month" size="sm" variant="outline" onClick={() => step(1)} />
                </>
              )}
            </div>
          </div>
          <div className="px-card pb-card">
            <AsyncContent query={query} skeleton={<Skeleton className="h-[38rem] w-full rounded-none" />} isEmpty={() => false}>
              {(items) => (
                <AnimatePresence mode="wait" initial={false} custom={dir}>
                  <motion.div
                    key={view === "month" ? `${bs.year}-${bs.month}` : "agenda"}
                    custom={dir}
                    variants={view === "month" ? stepSlide : panelSwap}
                    initial={view === "month" ? "enter" : "hidden"}
                    animate={view === "month" ? "center" : "show"}
                    exit="exit"
                  >
                    {view === "month" ? grid(items) : <AgendaView from={anchor} items={items} showBs />}
                  </motion.div>
                </AnimatePresence>
              )}
            </AsyncContent>
            {view === "month" && (
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-fg-muted">
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 bg-danger" aria-hidden /> Holiday or day off
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 bg-primary" aria-hidden /> Today
                </span>
                {CATEGORIES.filter((c) => c !== "holiday" && cats.includes(c)).map((c) => (
                  <span key={c} className="flex items-center gap-1.5">
                    <span className={cn("h-2.5 w-2.5", EVENT_CATEGORY[c].dot)} aria-hidden /> {EVENT_CATEGORY[c].label}
                  </span>
                ))}
              </div>
            )}
          </div>
        </Card>

        {/* ── Side ── */}
        <div className="grid gap-grid md:grid-cols-2 xl:grid-cols-1">
          <Card
            title="Coming Up"
            actions={
              <Button variant="link" size="sm" onClick={() => setUrl({ view: "agenda", date: "" })}>
                View all
              </Button>
            }
          >
            <AsyncContent query={upcoming} compact skeleton={<ListSkeleton rows={4} />}>
              {(list) => (
                <ul className="-my-1 divide-y divide-border">
                  {list.map((e) => {
                    const b = adToBs(e.start);
                    return (
                      <li key={e.id}>
                        <Link to={e.holidayId ? commPaths.holidays() : commPaths.event(e.id)} className="flex items-center gap-3 py-2.5 hover:bg-surface-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
                          <span className={cn("grid w-12 shrink-0 place-items-center border-l-2 py-1", e.holidayId ? "border-danger bg-danger-soft" : cn(EVENT_CATEGORY[e.category].soft, "border-current", EVENT_CATEGORY[e.category].text))}>
                            <span lang="ne" className="text-lg font-semibold leading-none text-fg">{b ? toNepaliDigits(b.day) : e.start.slice(8)}</span>
                            <span lang="ne" className="mt-0.5 text-2xs font-medium text-fg-muted">{b ? BS_MONTH_NAMES_NE[b.month] : monthShort(e.start)}</span>
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-fg">{e.title}</span>
                            <span className="block truncate text-xs text-fg-muted">
                              {dayDate(e.start)} · {e.holidayId ? "Everyone" : e.audienceLabel}
                              {(e.rsvpGoing ?? 0) > 0 && ` · ${fmtCount(e.rsvpGoing ?? 0)} going`}
                            </span>
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </AsyncContent>
          </Card>

          <Card title="Show">
            <div className="space-y-5">
              <ul className="space-y-2.5">
                {CATEGORIES.map((c) => (
                  <li key={c}>
                    <label className="flex cursor-pointer items-center gap-3 text-sm text-fg">
                      <Checkbox checked={cats.includes(c)} onCheckedChange={(v) => toggleCat(c, v === true)} />
                      <span className="flex-1">{EVENT_CATEGORY[c].label}</span>
                      <span className={cn("h-2.5 w-2.5", c === "holiday" ? "bg-danger" : EVENT_CATEGORY[c].dot)} aria-hidden />
                    </label>
                  </li>
                ))}
              </ul>
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-fg-muted">For</p>
                <SegmentedControl ariaLabel="Audience" semantics="radio" variant="pills" size="sm" value={url.aud} onChange={(v) => setUrl({ aud: v })} options={AUDIENCE.map((a) => ({ value: a.value, label: a.label }))} />
              </div>
            </div>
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
        <PrintSheet title={`School Calendar — ${BS_MONTH_NAMES[bs.month]} ${bs.year}`}>
          <div className="print-landscape space-y-2 p-2">
            <h1 className="text-xl font-semibold">
              {schoolName()} · <span lang="ne">{titleNe}</span> · {titleEn}
            </h1>
            {grid(query.data, true)}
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
