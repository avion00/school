/**
 * Timetable › Master View: the whole school on one screen — every class,
 * teacher or room × one day's periods (that date's bell schedule, with
 * substitutions and room changes applied).
 * URL: ?by=class|teacher|room&date=<yyyy-mm-dd>&q=&zoom=  (old ?day=sun..fri links still work)
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeftRight,
  Building2,
  CalendarDays,
  CheckCircle2,
  DoorOpen,
  FileDown,
  Maximize2,
  Minimize2,
  PanelRightClose,
  PanelRightOpen,
  UserRound,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useNavigate } from "react-router-dom";

import { PageHeader } from "@/components/layout/PageHeader";
import { TimetablePrintSheet, type PrintCell } from "@/components/timetable/TimetablePrintSheet";
import { SubjectDot } from "@/components/timetable/LessonBlock";
import { LessonPopover, type LessonAction } from "@/components/timetable/LessonPopover";
import { shortTeacher, slotShort, slotTime } from "@/components/timetable/meta";
import { ConflictsCard, RoomUsageCard, SummaryCard } from "@/components/timetable/master/MasterSidePanel";
import { LessonBlock } from "@/components/timetable/LessonBlock";
import { TimetableGrid, type TimetableGridRow, type TimetableNow } from "@/components/timetable/TimetableGrid";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { CalendarPopover } from "@/components/ui/CalendarPopover";
import { SearchField } from "@/components/ui/FilterBar";
import { IconButton } from "@/components/ui/icon-button";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { useHappeningNow, useMasterGrid, useRoomUsage, useTimetableReference } from "@/hooks/timetable/useTimetable";
import { useFormat } from "@/hooks/useFormat";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { usePrint } from "@/hooks/usePrint";
import { useSchoolNow } from "@/hooks/useSchoolNow";
import { useUrlState } from "@/hooks/useUrlState";
import { formatTime } from "@/lib/attendance";
import { parseIsoDay } from "@/lib/dates";
import { DURATION, EASE_OUT } from "@/lib/motion";
import { dateOfDay } from "@/lib/timetable/week";
import { cn } from "@/lib/utils";
import { timetableService } from "@/services/timetableService";
import type { Conflict, LessonView, MasterBy, MasterRow, SchoolDay } from "@/types/timetable";

const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri"] as const;
const ZOOMS = ["comfortable", "compact", "dense"] as const;
type Zoom = (typeof ZOOMS)[number];
const ZOOM_PCT = [100, 85, 70] as const;
const ROOM_TYPE: Record<string, string> = { lab: "Science lab", "computer-lab": "Computer lab", hall: "Hall", library: "Library", classroom: "Classroom" };
const initials = (name: string | null | undefined) =>
  (name ?? "")
    .replace(/^(Mr|Ms|Mrs|Dr)\.\s+/, "")
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase() || "—";

export function MasterTimetablePage() {
  const today = timetableService.today();
  const format = useFormat();
  const [url, setUrl] = useUrlState({ by: "class", date: "", day: "", grade: "", section: "", subject: "", q: "", zoom: "compact" });
  const by: MasterBy = url.by === "teacher" || url.by === "room" ? url.by : "class";
  const legacyDay = DAY_KEYS.indexOf(url.day as (typeof DAY_KEYS)[number]);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(url.date) ? url.date : legacyDay >= 0 ? dateOfDay(parseIsoDay(today), legacyDay as SchoolDay) : today;
  const dayName = format.date(date, { style: "weekday" });
  const setDate = (iso: string) => setUrl({ date: iso === today ? "" : iso, day: "" }, { push: true });
  const zoom: Zoom = (ZOOMS as readonly string[]).includes(url.zoom) ? (url.zoom as Zoom) : "compact";
  const zoomIdx = ZOOMS.indexOf(zoom);
  // ZOOMS runs large → small, so zooming in moves towards index 0.
  const zoomTo = useCallback((idx: number) => {
    const next = ZOOMS[Math.min(ZOOMS.length - 1, Math.max(0, idx))];
    setUrl({ zoom: next === "compact" ? "" : next });
  }, [setUrl]);
  const zoomRef = useRef(zoomIdx);
  zoomRef.current = zoomIdx;
  const gridWrap = useRef<HTMLDivElement>(null);
  const gesture = useRef({ acc: 0, last: 0, base: 1 });
  const isToday = date === today;

  const [source, setSource] = useState<"published" | "draft">("published");
  const query = useMasterGrid(by, date, source);
  const usage = useRoomUsage(date);
  const reference = useTimetableReference();
  const nowQuery = useHappeningNow();
  const schoolNow = useSchoolNow(30_000);
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const phone = useMediaQuery("(max-width: 767px)");
  const { printing, print } = usePrint();

  const shell = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  const [panel, setPanel] = useState(true);
  const [popover, setPopover] = useState<{ lesson: LessonView; anchor: HTMLElement } | null>(null);
  const [focusCell, setFocusCell] = useState<{ rowId: string; slotId: string; key: number } | null>(null);
  const [phoneRow, setPhoneRow] = useState("");

  useEffect(() => {
    const on = () => setFull(document.fullscreenElement === shell.current);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  // Ctrl/⌘ + mouse wheel and trackpad pinch (sent as ctrl+wheel; Safari sends gesture events) zoom the grid, not the page.
  useEffect(() => {
    const el = gridWrap.current;
    if (!el) return;
    const g = gesture.current;
    const step = (dir: 1 | -1) => {
      const now = performance.now();
      if (now - g.last < 180) return;
      g.last = now;
      zoomTo(zoomRef.current + dir);
    };
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      g.acc += e.deltaY;
      if (Math.abs(g.acc) >= 40) {
        step(g.acc > 0 ? 1 : -1);
        g.acc = 0;
      }
    };
    const onGestureStart = (e: Event) => {
      e.preventDefault();
      g.base = 1;
    };
    const onGesture = (e: Event) => {
      e.preventDefault();
      const scale = (e as Event & { scale?: number }).scale ?? 1;
      if (scale / g.base > 1.15 || scale / g.base < 0.87) {
        step(scale > g.base ? -1 : 1);
        g.base = scale;
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("gesturestart", onGestureStart);
    el.addEventListener("gesturechange", onGesture);
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("gesturestart", onGestureStart);
      el.removeEventListener("gesturechange", onGesture);
    };
  });
  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    else void shell.current?.requestFullscreen?.().catch(() => undefined);
  };

  const grid = query.data ?? null;
  const columns = useMemo(() => (grid ? [...grid.schedule.slots].sort((a, b) => a.order - b.order) : []), [grid]);
  const classCols = columns.filter((c) => c.type === "class");

  const subjects = reference.data?.subjects ?? [];
  const rows = useMemo(() => {
    const text = url.q.trim().toLowerCase();
    if (!text) return grid?.rows ?? [];
    return (grid?.rows ?? []).filter((r) => {
      const cells = Object.values(r.cells);
      const hay = [r.label, r.sub ?? "", r.teacher?.name ?? "", ...cells.flatMap((l) => (l ? [l.section.short, l.teacher?.name ?? "", l.room?.name ?? "", l.subject.name] : []))].join(" ").toLowerCase();
      return hay.includes(text);
    });
  }, [grid, url.q]);
  const filtered = Boolean(url.q);
  const clearFilters = () => setUrl({ q: "", grade: "", section: "", subject: "" }, { push: true });

  const rowById = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);
  const lessonAt = useCallback((rowId: string, slotId: string) => rowById.get(rowId)?.cells[slotId] ?? null, [rowById]);

  const gridRows: TimetableGridRow[] = rows.map((r) => ({
    id: r.id,
    label: by === "class" ? `Class ${r.label}` : r.label,
    sub: rowSub(r, by),
    ariaLabel: by === "class" ? `Class ${r.label}` : r.label,
    muted: r.onLeave,
    leading:
      by === "room" ? (
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-pill bg-surface-muted text-fg-muted">
          {r.room?.type === "classroom" ? <DoorOpen className="h-4 w-4" aria-hidden /> : <Building2 className="h-4 w-4" aria-hidden />}
        </span>
      ) : r.teacher ? (
        <PersonAvatar name={r.teacher.name} src={r.teacher.photoUrl} size="sm" className={cn(r.onLeave && "grayscale")} />
      ) : undefined,
  }));

  const n = nowQuery.data;
  const now: TimetableNow | null =
    isToday && n?.slot && n.isSchoolDay && columns.some((c) => c.id === n.slot?.id)
      ? { slotId: n.slot.id, progress: n.progress, label: formatTime(`${String(schoolNow.getHours()).padStart(2, "0")}:${String(schoolNow.getMinutes()).padStart(2, "0")}`) }
      : null;

  const detail = (l: LessonView) => {
    const ti = l.teacher ? initials(l.teacher.name) : null;
    if (by === "class") return zoom === "comfortable" ? [ti, l.room?.name].filter(Boolean).join(" · ") : (ti ?? "");
    if (by === "teacher") return zoom === "comfortable" ? [l.section.short, l.room?.name].filter(Boolean).join(" · ") : l.section.short;
    return zoom === "comfortable" ? [l.section.short, ti].filter(Boolean).join(" · ") : l.section.short;
  };

  const focusConflict = (c: Conflict) => {
    const ids = new Set(c.lessonIds);
    const find = (list: MasterRow[]) => {
      for (const r of list) for (const [slotId, l] of Object.entries(r.cells)) if (l && ids.has(l.id) && (!c.teacherId || by !== "teacher" || r.id === c.teacherId)) return { rowId: r.id, slotId };
      return null;
    };
    let hit = find(rows);
    if (!hit && grid) {
      hit = find(grid.rows);
      if (hit) clearFilters();
    }
    if (hit) setFocusCell({ ...hit, key: Date.now() });
  };

  const lessonActions = (l: LessonView): LessonAction[] => [
    { id: "class", label: "Open class timetable", icon: CalendarDays, onSelect: () => navigate(`/timetable/class/${l.section.classId}/${l.section.id}?mode=edit`) },
    ...(l.teacher ? [{ id: "teacher", label: `${shortTeacher(l.teacher.name)}'s timetable`, icon: UserRound, onSelect: () => navigate(`/timetable/teachers?teacher=${l.teacher?.id}`) }] : []),
    { id: "swap", label: "Swap or adjust…", icon: ArrowLeftRight, onSelect: () => navigate(`/timetable/adjustments${isToday ? "" : `?date=${date}`}`) },
  ];
  const when = (l: LessonView) => {
    const slot = classCols.find((s) => s.id === l.slotId);
    return slot ? `${dayName} · ${slotShort(slot, classCols)} · ${slotTime(slot)}` : dayName;
  };

  const errors = grid?.conflicts.filter((c) => c.severity === "error").length ?? 0;
  const conflictCount = grid?.conflicts.length ?? 0;
  const density = zoom === "comfortable" ? "normal" : "compact";
  const viewKey = `${by}|${date}|${source}`;

  if (query.isSuccess && !query.data)
    return (
      <div className="space-y-6">
        <Header full={full} onFull={toggleFull} onPrint={print} date={date} onDate={setDate} disabled />
        <Card className="p-card">
          <EmptyState icon={CalendarDays} title="No timetable yet" description="Generate one from the teaching assignments — it takes a few seconds." action={<Button permission="timetable.create" shape="pill" onClick={() => navigate("/timetable/generate")}>Generate one</Button>} />
        </Card>
      </div>
    );

  return (
    <div ref={shell} className={cn("space-y-5", full && "h-full overflow-auto bg-bg p-6")}>
      <Header full={full} onFull={toggleFull} onPrint={print} date={date} onDate={setDate} disabled={!grid} />

      <div className="flex flex-wrap items-center gap-3">
        <SegmentedControl
          ariaLabel="View by"
          variant="surface"
          size="md"
          value={by}
          onChange={(v) => setUrl({ by: v as MasterBy }, { push: true })}
          options={[
            { value: "class", label: "By Class", icon: Users },
            { value: "teacher", label: "By Teacher", icon: UserRound },
            { value: "room", label: "By Room", icon: Building2 },
          ]}
        />
        {!isToday && (
          <button
            type="button"
            onClick={() => setDate(today)}
            title="Back to today"
            className="inline-flex h-11 items-center gap-2 rounded-pill border border-border bg-surface pl-4 pr-3 text-sm font-medium text-fg shadow-card transition-colors hover:text-primary"
          >
            {format.date(date, { style: "weekday" })}, {format.date(date, { style: "dayMonth" })}
            <X className="h-4 w-4 text-fg-muted" aria-hidden />
            <span className="sr-only">, back to today</span>
          </button>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {grid?.hasDraft && (
            <button type="button" onClick={() => setSource((s) => (s === "draft" ? "published" : "draft"))} className="rounded-pill focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
              <StatusChip tone={source === "draft" ? "warning" : "neutral"} dot>
                {source === "draft" ? "Showing draft · show published" : "Draft open · preview"}
              </StatusChip>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setPanel(true);
              window.setTimeout(() => document.getElementById("master-conflicts")?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }), 50);
            }}
            disabled={!grid}
            className="rounded-pill focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
            aria-label={conflictCount ? `${conflictCount} conflicts — show them` : "No conflicts"}
          >
            <StatusChip tone={!grid ? "neutral" : errors ? "danger" : conflictCount ? "warning" : "success"} className="gap-1.5">
              {conflictCount ? <AlertTriangle className="h-3.5 w-3.5" aria-hidden /> : <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />}
              {conflictCount ? `${conflictCount} ${conflictCount === 1 ? "conflict" : "conflicts"}` : "No conflicts"}
            </StatusChip>
          </button>
        </div>
      </div>

      <p className="sr-only" aria-live="polite">
        {grid ? (conflictCount ? `${conflictCount} conflicts on ${dayName}.` : `No conflicts on ${dayName}.`) : ""}
      </p>

      {grid?.holiday && <Callout tone="info" title="Holiday">No lessons on {dayName} — the school is closed.</Callout>}

      <div className={cn("grid grid-cols-[minmax(0,1fr)] gap-grid", panel && "min-[1600px]:grid-cols-[minmax(0,1fr)_19rem]")}>
        <Card
          title={`${dayName}, ${format.date(date, { style: "dayMonth" })}${isToday ? " · Today" : ""}`}
          subtitle={
            grid
              ? [grid.special ? `${grid.schedule.name}: ${grid.special.reason}` : grid.schedule.name, `${rows.length} ${by === "class" ? "classes" : by === "teacher" ? "teachers" : "rooms"}`, `${classCols.length} periods`, by === "room" ? "empty = free room" : ""].filter(Boolean).join(" · ")
              : undefined
          }
          actions={
            <div className="flex w-full items-center gap-2 sm:w-auto">
              <SearchField value={url.q} onChange={(q) => setUrl({ q })} placeholder={`Find ${by === "class" ? "class or teacher" : by === "teacher" ? "teacher or class" : "room"}…`} label="Find class, teacher or room" className="w-full sm:w-64" />
              {!phone && (
                <div className="flex h-11 shrink-0 items-center gap-0.5 rounded-pill border border-border bg-surface px-1" role="group" aria-label="Zoom" title="Zoom — or hold Ctrl and scroll, or pinch the touchpad">
                  <IconButton icon={ZoomOut} label="Zoom out" variant="ghost" size="sm" onClick={() => zoomTo(zoomIdx + 1)} disabled={zoomIdx === ZOOMS.length - 1} />
                  <button type="button" onClick={() => zoomTo(1)} className="min-w-[3.25rem] rounded-pill px-1 text-center text-xs font-medium tabular text-fg hover:text-primary" aria-label={`Zoom ${ZOOM_PCT[zoomIdx]} percent — reset`}>
                    {ZOOM_PCT[zoomIdx]}%
                  </button>
                  <IconButton icon={ZoomIn} label="Zoom in" variant="ghost" size="sm" onClick={() => zoomTo(zoomIdx - 1)} disabled={zoomIdx === 0} />
                </div>
              )}
              <IconButton icon={panel ? PanelRightClose : PanelRightOpen} label={panel ? "Hide side panel" : "Show side panel"} variant="ghost" size="sm" onClick={() => setPanel((p) => !p)} className="hidden min-[1600px]:inline-flex" />
            </div>
          }
          bodyClassName="min-w-0"
        >
          {query.isError ? (
            <ErrorState onRetry={() => void query.refetch()} />
          ) : !grid ? (
            <div className="space-y-1.5">
              {Array.from({ length: 8 }, (_, i) => (
                <Skeleton key={i} className="h-12 w-full rounded-control" />
              ))}
            </div>
          ) : !rows.length ? (
            <EmptyState icon={Users} title="No results" description="Nothing matches this search." action={filtered ? <Button variant="outline" shape="pill" onClick={clearFilters}>Clear search</Button> : undefined} />
          ) : phone ? (
            <PhoneList rows={rows} by={by} value={phoneRow || rows[0].id} onChange={setPhoneRow} columns={columns} onLessonClick={(lesson, anchor) => setPopover({ lesson, anchor })} />
          ) : (
            <div ref={gridWrap}>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={viewKey} initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? undefined : { opacity: 0 }} transition={{ duration: DURATION.normal, ease: EASE_OUT }}>
                <TimetableGrid
                  caption={`Master timetable by ${by}, ${dayName}`}
                  columns={columns}
                  rows={gridRows}
                  lessonAt={lessonAt}
                  isOpen={(rowId, slotId) => !rowById.get(rowId)?.eventSlots?.includes(slotId)}
                  closedRowLabel={(rowId) => (grid.special && rowById.get(rowId)?.eventSlots?.length ? grid.special.reason : undefined)}
                  density={density}
                  tight={zoom === "dense"}
                  blockLayout={zoom === "comfortable" ? "stacked" : "inline"}
                  secondary="none"
                  showRoom={false}
                  lessonDetail={detail}
                  lessonTag={(l) => (by === "room" && (grid?.roomBookings[`${l.room?.id}|${l.slotId}`] ?? 0) > 1 ? `+${(grid?.roomBookings[`${l.room?.id}|${l.slotId}`] ?? 1) - 1}` : by === "teacher" && l.adjustment?.type === "substitution" ? "Sub" : l.adjustment?.type === "cancelled" ? "Off" : undefined)}
                  now={now}
                  onLessonClick={(lesson, anchor) => setPopover({ lesson, anchor })}
                  windowed
                  tooltips
                  focusCell={focusCell}
                  rowHeaderWidth={by === "class" ? "minmax(9rem, 11rem)" : "minmax(12rem, 15rem)"}
                  rowHeaderLabel={by === "class" ? "Class" : by === "teacher" ? "Teacher" : "Room"}
                  maxHeightClassName={full ? "max-h-[calc(100dvh-16rem)]" : "max-h-[calc(100dvh-var(--topbar-height)-11rem)]"}
                  className="transition-[height] duration-base"
                />
              </motion.div>
            </AnimatePresence>
            </div>
          )}
          {grid && rows.length > 0 && subjects.length > 0 && (
            <ul className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border pt-3 text-xs text-fg-muted" aria-label="Subject colours">
              {subjects.map((s) => (
                <li key={s.id} className="inline-flex items-center gap-1.5">
                  <SubjectDot colorIndex={s.colorIndex} />
                  {s.name}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <AnimatePresence initial={false}>
          {panel && (
            <motion.aside
              initial={reduce ? false : { opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduce ? undefined : { opacity: 0, x: 16 }}
              transition={{ duration: DURATION.normal, ease: EASE_OUT }}
              className="grid grid-cols-[minmax(0,1fr)] content-start gap-grid md:grid-cols-3 min-[1600px]:grid-cols-1"
              aria-label="Room usage, conflicts and summary"
            >
              <RoomUsageCard usage={usage.data} loading={usage.isPending} onPick={(name) => setUrl({ by: "room", q: name }, { push: true })} />
              <ConflictsCard id="master-conflicts" conflicts={grid?.conflicts ?? []} loading={!grid} onFocus={focusConflict} />
              <SummaryCard grid={grid} adjustmentsHref={`/timetable/adjustments${isToday ? "" : `?date=${date}`}`} />
            </motion.aside>
          )}
        </AnimatePresence>
      </div>

      <LessonPopover lesson={popover?.lesson ?? null} anchor={popover?.anchor ?? null} when={popover ? when(popover.lesson) : undefined} actions={popover ? lessonActions(popover.lesson) : []} onClose={() => setPopover(null)} />

      {printing && grid && (
        <TimetablePrintSheet
          compact
          eyebrow={`Master timetable · by ${by}`}
          rowHeader={by === "class" ? "Class" : by === "teacher" ? "Teacher" : "Room"}
          title={`${dayName}, ${format.date(date, { style: "dayMonth" })}`}
          subtitle={`${grid.schedule.name}${grid.special ? `: ${grid.special.reason}` : ""} · ${grid.source === "draft" ? "Draft" : "Published"}${filtered ? ` · filtered by "${url.q}"` : ""}`}
          stats={[
            { label: by === "class" ? "Classes" : by === "teacher" ? "Teachers" : "Rooms", value: rows.length },
            { label: "Periods", value: classCols.length },
            { label: "Conflicts", value: conflictCount },
          ]}
          slots={grid.schedule.slots}
          rows={rows.map((r) => {
            const cells: Record<string, PrintCell> = {};
            for (const s of classCols) {
              const l = r.cells[s.id];
              if (l) cells[s.id] = { kind: "lesson", title: by === "class" ? l.subject.short : l.section.short, detail: by === "class" ? initials(l.teacher?.name) : l.subject.short, colorIndex: l.subject.colorIndex, tag: l.adjustment?.type === "substitution" ? "Sub" : undefined };
              else if (!r.eventSlots?.includes(s.id)) cells[s.id] = { kind: "free" };
            }
            return { label: by === "class" ? `Class ${r.label}` : r.label, blocked: r.onLeave ? "On leave" : undefined, cells };
          })}
          subjects={subjects}
        />
      )}
    </div>
  );
}

function rowSub(r: MasterRow, by: MasterBy): string | undefined {
  if (by === "class") return r.teacher ? r.teacher.name : "No class teacher";
  if (by === "teacher") return r.onLeave ? "On leave today" : r.sub ? r.sub.charAt(0).toUpperCase() + r.sub.slice(1) : undefined;
  return r.room ? `${ROOM_TYPE[r.room.type] ?? r.room.type} · ${r.room.capacity} seats` : r.sub;
}

function Header({ full, onFull, onPrint, date, onDate, disabled }: { full: boolean; onFull: () => void; onPrint: () => void; date: string; onDate: (iso: string) => void; disabled?: boolean }) {
  const calendarRef = useRef<HTMLButtonElement>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const iconClass = "h-11 w-11 rounded-pill shadow-card";
  return (
    <PageHeader
      size={full ? "default" : "display"}
      breadcrumbs={full ? undefined : [{ label: "Timetable", to: "/timetable" }, { label: "Master View" }]}
      title="Master Timetable"
      description="The whole school on one screen."
      actions={
        <>
          <IconButton ref={calendarRef} icon={CalendarDays} label="Choose a date" size="lg" variant="outline" className={iconClass} aria-expanded={calendarOpen} onClick={() => setCalendarOpen((o) => !o)} />
          <CalendarPopover anchor={calendarRef} open={calendarOpen} onClose={() => setCalendarOpen(false)} value={date} label="Choose a date" onSelect={(iso) => (setCalendarOpen(false), onDate(iso))} />
          <IconButton icon={FileDown} label="Export PDF" size="lg" variant="outline" className={iconClass} onClick={onPrint} disabled={disabled} />
          <Button size="lg" shape="pill" onClick={onFull}>
            {full ? <Minimize2 aria-hidden /> : <Maximize2 aria-hidden />}
            {full ? "Exit Full Screen" : "Full Screen"}
          </Button>
        </>
      }
    />
  );
}

/** Phones: one class / teacher / room at a time as a list of periods. */
function PhoneList({
  rows,
  by,
  value,
  onChange,
  columns,
  onLessonClick,
}: {
  rows: MasterRow[];
  by: MasterBy;
  value: string;
  onChange: (id: string) => void;
  columns: { id: string; type: string; name: string; start: string; end: string; order: number }[];
  onLessonClick: (l: LessonView, anchor: HTMLElement) => void;
}) {
  const row = rows.find((r) => r.id === value) ?? rows[0];
  const classCols = columns.filter((c) => c.type === "class");
  return (
    <div className="space-y-3">
      <PremiumSelect aria-label={by === "class" ? "Class" : by === "teacher" ? "Teacher" : "Room"} value={row.id} onChange={onChange} options={rows.map((r) => ({ value: r.id, label: by === "class" ? `Class ${r.label}` : r.label }))} />
      <ul className="space-y-1.5">
        {columns.map((s) =>
          s.type !== "class" ? (
            <li key={s.id} className="rounded-control bg-hatch px-3 py-1.5 text-2xs font-medium text-fg-muted">
              {s.name} · {formatTime(s.start)}
            </li>
          ) : (
            <li key={s.id} className="flex items-stretch gap-3">
              <span className="w-14 shrink-0 py-2 text-xs">
                <span className="block font-semibold text-fg">{slotShort(s as never, classCols as never)}</span>
                <span className="text-fg-muted">{formatTime(s.start)}</span>
              </span>
              {row.cells[s.id] ? (
                <button type="button" className="min-w-0 flex-1 text-left" onClick={(e) => onLessonClick(row.cells[s.id] as LessonView, e.currentTarget)}>
                  <LessonBlock lesson={row.cells[s.id] as LessonView} secondary={by === "class" ? "teacher" : "class"} className="min-h-12" />
                </button>
              ) : (
                <span className="flex min-h-12 flex-1 items-center rounded-control border border-dashed border-border px-3 text-xs text-fg-muted">{row.onLeave ? "On leave" : "Free"}</span>
              )}
            </li>
          ),
        )}
      </ul>
    </div>
  );
}
