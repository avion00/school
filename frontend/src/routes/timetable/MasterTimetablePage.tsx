/**
 * Timetable › Master View: the whole school on one screen — every class,
 * teacher or room × one day's periods (that date's bell schedule, with
 * substitutions and room changes applied).
 * URL: ?by=class|teacher|room&day=sun..fri&grade=&section=&subject=&q=&zoom=
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeftRight,
  BookOpen,
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  DoorOpen,
  FileDown,
  Maximize2,
  Minimize2,
  PanelRightClose,
  PanelRightOpen,
  UserRound,
  Users,
} from "lucide-react";
import { useNavigate } from "react-router-dom";

import { PageHeader } from "@/components/layout/PageHeader";
import { PrintTable } from "@/components/print/PrintTable";
import { SubjectDot } from "@/components/timetable/LessonBlock";
import { LessonPopover, type LessonAction } from "@/components/timetable/LessonPopover";
import { DAY_LONG, DAY_SHORT, shortTeacher, slotShort, slotTime } from "@/components/timetable/meta";
import { ConflictsCard, RoomUsageCard, SummaryCard } from "@/components/timetable/master/MasterSidePanel";
import { LessonBlock } from "@/components/timetable/LessonBlock";
import { TimetableGrid, type TimetableGridRow, type TimetableNow } from "@/components/timetable/TimetableGrid";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { FilterBar, SearchField } from "@/components/ui/FilterBar";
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
import { dateOfDay, SCHOOL_DAYS, schoolDayOfIso } from "@/lib/timetable/week";
import { cn } from "@/lib/utils";
import { timetableService } from "@/services/timetableService";
import type { Conflict, LessonView, MasterBy, MasterRow, SchoolDay } from "@/types/timetable";

const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri"] as const;
const ZOOMS = ["comfortable", "compact", "dense"] as const;
type Zoom = (typeof ZOOMS)[number];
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
  const todayDay = schoolDayOfIso(today);
  const [url, setUrl] = useUrlState({ by: "class", day: DAY_KEYS[todayDay ?? 0], grade: "", section: "", subject: "", q: "", zoom: "comfortable" });
  const by: MasterBy = url.by === "teacher" || url.by === "room" ? url.by : "class";
  const dayIdx = Math.max(0, DAY_KEYS.indexOf(url.day as (typeof DAY_KEYS)[number])) as SchoolDay;
  const date = dateOfDay(parseIsoDay(today), dayIdx);
  const zoom: Zoom = (ZOOMS as readonly string[]).includes(url.zoom) ? (url.zoom as Zoom) : "comfortable";
  const isToday = date === today;

  const [source, setSource] = useState<"published" | "draft">("published");
  const query = useMasterGrid(by, date, source);
  const usage = useRoomUsage(date);
  const reference = useTimetableReference();
  const nowQuery = useHappeningNow();
  const schoolNow = useSchoolNow(30_000);
  const navigate = useNavigate();
  const format = useFormat();
  const reduce = useReducedMotion();
  const phone = useMediaQuery("(max-width: 767px)");
  const { printing, print } = usePrint();

  const shell = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  const [panel, setPanel] = useState(true);
  const [legendOpen, setLegendOpen] = useState(false);
  const [popover, setPopover] = useState<{ lesson: LessonView; anchor: HTMLElement } | null>(null);
  const [focusCell, setFocusCell] = useState<{ rowId: string; slotId: string; key: number } | null>(null);
  const [phoneRow, setPhoneRow] = useState("");

  useEffect(() => {
    const on = () => setFull(document.fullscreenElement === shell.current);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    else void shell.current?.requestFullscreen?.().catch(() => undefined);
  };

  const grid = query.data ?? null;
  const columns = useMemo(() => (grid ? [...grid.schedule.slots].sort((a, b) => a.order - b.order) : []), [grid]);
  const classCols = columns.filter((c) => c.type === "class");

  /* Filters (client side: grade, section letter, subject, search). */
  const grades = useMemo(() => [...new Set((reference.data?.sections ?? []).map((s) => s.grade))].sort((a, b) => a - b), [reference.data]);
  const letters = useMemo(() => [...new Set((reference.data?.sections ?? []).map((s) => s.section))].sort(), [reference.data]);
  const subjects = reference.data?.subjects ?? [];
  const cellMatches = useCallback(
    (l: LessonView | null) => Boolean(l) && (!url.grade || String(l?.section.grade) === url.grade) && (!url.section || l?.section.section === url.section),
    [url.grade, url.section],
  );
  const rows = useMemo(() => {
    const text = url.q.trim().toLowerCase();
    return (grid?.rows ?? []).filter((r) => {
      const cells = Object.values(r.cells);
      if (by === "class") {
        if (url.grade && String(r.grade) !== url.grade) return false;
        if (url.section && !r.label.endsWith(url.section)) return false;
      } else if ((url.grade || url.section) && !cells.some(cellMatches)) return false;
      if (url.subject && !r.subjectIds.includes(url.subject)) return false;
      if (!text) return true;
      const hay = [r.label, r.sub ?? "", r.teacher?.name ?? "", ...cells.flatMap((l) => (l ? [l.section.short, l.teacher?.name ?? "", l.room?.name ?? "", l.subject.name] : []))].join(" ").toLowerCase();
      return hay.includes(text);
    });
  }, [grid, by, url.grade, url.section, url.subject, url.q, cellMatches]);
  const filtered = Boolean(url.grade || url.section || url.subject || url.q);
  const clearFilters = () => setUrl({ grade: "", section: "", subject: "", q: "" }, { push: true });

  const rowById = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);
  const lessonAt = useCallback((rowId: string, slotId: string) => rowById.get(rowId)?.cells[slotId] ?? null, [rowById]);
  const dimmed = url.subject || ((url.grade || url.section) && by !== "class") ? (l: LessonView) => (url.subject ? l.subjectId !== url.subject && !l.subject.name.includes(subjects.find((s) => s.id === url.subject)?.name ?? "§") : false) || ((url.grade || url.section) && by !== "class" ? !cellMatches(l) : false) : undefined;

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
    return slot ? `${DAY_LONG[dayIdx]} · ${slotShort(slot, classCols)} · ${slotTime(slot)}` : DAY_LONG[dayIdx];
  };

  const errors = grid?.conflicts.filter((c) => c.severity === "error").length ?? 0;
  const conflictCount = grid?.conflicts.length ?? 0;
  const density = zoom === "comfortable" ? "normal" : "compact";
  const viewKey = `${by}|${date}|${source}`;

  if (query.isSuccess && !query.data)
    return (
      <div className="space-y-6">
        <Header full={full} onFull={toggleFull} onPrint={print} by={by} setBy={(v) => setUrl({ by: v }, { push: true })} day={dayIdx} today={todayDay} setDay={(d) => setUrl({ day: DAY_KEYS[d] }, { push: true })} disabled />
        <Card className="p-card">
          <EmptyState icon={CalendarDays} title="No timetable yet" description="Generate one from the teaching assignments — it takes a few seconds." action={<Button permission="timetable.create" shape="pill" onClick={() => navigate("/timetable/generate")}>Generate one</Button>} />
        </Card>
      </div>
    );

  return (
    <div ref={shell} className={cn("space-y-5", full && "h-full overflow-auto bg-bg p-6")}>
      <Header full={full} onFull={toggleFull} onPrint={print} by={by} setBy={(v) => setUrl({ by: v }, { push: true })} day={dayIdx} today={todayDay} setDay={(d) => setUrl({ day: DAY_KEYS[d] }, { push: true })} disabled={!grid} />

      {/* Toolbar */}
      <Card className="space-y-3 p-card">
        <div className="flex flex-wrap items-center gap-3">
          <FilterBar
            className="min-w-0 flex-1"
            leading={<SearchField value={url.q} onChange={(q) => setUrl({ q })} placeholder="Find class, teacher or room…" label="Find class, teacher or room" className="w-full sm:w-64" />}
            filters={[
              { key: "grade", label: "Grade", allLabel: "All grades", value: url.grade, onChange: (grade) => setUrl({ grade }, { push: true }), options: grades.map((g) => ({ value: String(g), label: `Class ${g}` })) },
              { key: "section", label: "Section", allLabel: "All sections", value: url.section, onChange: (section) => setUrl({ section }, { push: true }), options: letters.map((s) => ({ value: s, label: `Section ${s}` })) },
              { key: "subject", label: "Subject", allLabel: "All subjects", value: url.subject, onChange: (subject) => setUrl({ subject }, { push: true }), options: subjects.map((s) => ({ value: s.id, label: s.name })) },
            ]}
            onClearAll={clearFilters}
          />
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs text-fg-muted">
              <span>Comfortable</span>
              <input
                type="range"
                min={0}
                max={2}
                step={1}
                value={ZOOMS.indexOf(zoom)}
                onChange={(e) => setUrl({ zoom: ZOOMS[Number(e.target.value)] })}
                aria-label="Zoom"
                aria-valuetext={zoom}
                className="h-1.5 w-24 cursor-pointer accent-[hsl(var(--color-primary))]"
              />
              <span>Compact</span>
            </label>
            <button
              type="button"
              onClick={() => {
                setPanel(true);
                window.setTimeout(() => document.getElementById("master-conflicts")?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }), 50);
              }}
              disabled={!grid}
              className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 rounded-pill"
              aria-label={conflictCount ? `${conflictCount} conflicts — show them` : "No conflicts"}
            >
              <StatusChip tone={!grid ? "neutral" : errors ? "danger" : conflictCount ? "warning" : "success"} className="gap-1.5">
                {conflictCount ? <AlertTriangle className="h-3.5 w-3.5" aria-hidden /> : <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />}
                Conflicts: {conflictCount}
              </StatusChip>
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border pt-3 text-xs text-fg-muted">
          <button type="button" onClick={() => setLegendOpen((o) => !o)} aria-expanded={legendOpen} className="inline-flex items-center gap-1 font-medium text-fg hover:text-primary">
            <BookOpen className="h-3.5 w-3.5" aria-hidden />
            Subject colours
            <ChevronDown className={cn("h-3.5 w-3.5 transition-transform duration-fast", legendOpen && "rotate-180")} aria-hidden />
          </button>
          {legendOpen ? (
            subjects.map((s) => (
              <span key={s.id} className="inline-flex items-center gap-1.5">
                <SubjectDot colorIndex={s.colorIndex} />
                {s.name}
              </span>
            ))
          ) : (
            <span className="flex items-center gap-1.5" aria-hidden>
              {subjects.slice(0, 10).map((s) => (
                <SubjectDot key={s.id} colorIndex={s.colorIndex} />
              ))}
            </span>
          )}
          {grid && (
            <span className="ml-auto inline-flex flex-wrap items-center gap-2">
              {grid.special && <StatusChip tone="violet" size="sm">{grid.schedule.name}: {grid.special.reason}</StatusChip>}
              {grid.hasDraft && (
                <button type="button" onClick={() => setSource((s) => (s === "draft" ? "published" : "draft"))} className="rounded-pill focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
                  <StatusChip tone={source === "draft" ? "warning" : "neutral"} size="sm" dot>
                    {source === "draft" ? "Showing the draft · show published" : "A draft is open · preview it"}
                  </StatusChip>
                </button>
              )}
              <span>
                {grid.schedule.name} · {format.date(date, { style: "weekday" })}, {format.date(date, { style: "dayMonth" })}
              </span>
            </span>
          )}
        </div>
      </Card>

      <p className="sr-only" aria-live="polite">
        {grid ? (conflictCount ? `${conflictCount} conflicts on ${DAY_LONG[dayIdx]}.` : `No conflicts on ${DAY_LONG[dayIdx]}.`) : ""}
      </p>

      {grid?.holiday && <Callout tone="info" title="Holiday">No lessons on {DAY_LONG[dayIdx]} — the school is closed.</Callout>}

      <div className={cn("grid grid-cols-[minmax(0,1fr)] gap-grid", panel && "min-[1600px]:grid-cols-[minmax(0,1fr)_19rem]")}>
        <Card
          title={by === "class" ? "By Class" : by === "teacher" ? "By Teacher" : "By Room"}
          icon={by === "class" ? Users : by === "teacher" ? UserRound : Building2}
          subtitle={grid ? `${rows.length} ${by === "class" ? "classes" : by === "teacher" ? "teachers" : "rooms"} · ${classCols.length} periods${by === "room" ? " · empty = free room" : ""}` : undefined}
          actions={<IconButton icon={panel ? PanelRightClose : PanelRightOpen} label={panel ? "Hide side panel" : "Show side panel"} variant="ghost" size="sm" onClick={() => setPanel((p) => !p)} className="hidden min-[1600px]:inline-flex" />}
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
            <EmptyState icon={Users} title="No results" description="Nothing matches these filters." action={filtered ? <Button variant="outline" shape="pill" onClick={clearFilters}>Clear filters</Button> : undefined} />
          ) : phone ? (
            <PhoneList rows={rows} by={by} value={phoneRow || rows[0].id} onChange={setPhoneRow} columns={columns} onLessonClick={(lesson, anchor) => setPopover({ lesson, anchor })} />
          ) : (
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={viewKey} initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? undefined : { opacity: 0 }} transition={{ duration: DURATION.normal, ease: EASE_OUT }}>
                <TimetableGrid
                  caption={`Master timetable by ${by}, ${DAY_LONG[dayIdx]}`}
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
                  dimmed={dimmed || undefined}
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
              <RoomUsageCard usage={usage.data} loading={usage.isPending} onPick={(name) => setUrl({ by: "room", q: name, grade: "", section: "", subject: "" }, { push: true })} />
              <ConflictsCard id="master-conflicts" conflicts={grid?.conflicts ?? []} loading={!grid} onFocus={focusConflict} />
              <SummaryCard grid={grid} adjustmentsHref={`/timetable/adjustments${isToday ? "" : `?date=${date}`}`} />
            </motion.aside>
          )}
        </AnimatePresence>
      </div>

      <LessonPopover lesson={popover?.lesson ?? null} anchor={popover?.anchor ?? null} when={popover ? when(popover.lesson) : undefined} actions={popover ? lessonActions(popover.lesson) : []} onClose={() => setPopover(null)} />

      {printing && grid && (
        <PrintTable
          landscape
          title={`Master timetable — by ${by} · ${DAY_LONG[dayIdx]}, ${format.date(date, { style: "dayMonth" })}`}
          subtitle={`${grid.schedule.name} schedule · ${grid.source === "draft" ? "Draft" : "Published"} · ${rows.length} ${by === "class" ? "classes" : by === "teacher" ? "teachers" : "rooms"}${filtered ? " (filtered)" : ""} · Subjects: ${subjects.map((s) => s.short).join(", ")}`}
          headers={[by === "class" ? "Class" : by === "teacher" ? "Teacher" : "Room", ...classCols.map((s) => `${slotShort(s, classCols)} ${formatTime(s.start)}`)]}
          rows={rows.map((r) => [
            by === "class" ? r.label : r.label,
            ...classCols.map((s) => {
              const l = r.cells[s.id];
              if (!l) return r.onLeave ? "Leave" : "";
              return by === "class" ? `${l.subject.short} · ${initials(l.teacher?.name)}` : by === "teacher" ? `${l.section.short} ${l.subject.short}` : `${l.section.short} ${l.subject.short}`;
            }),
          ])}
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

function Header({
  full,
  onFull,
  onPrint,
  by,
  setBy,
  day,
  today,
  setDay,
  disabled,
}: {
  full: boolean;
  onFull: () => void;
  onPrint: () => void;
  by: MasterBy;
  setBy: (b: MasterBy) => void;
  day: SchoolDay;
  today: SchoolDay | null;
  setDay: (d: SchoolDay) => void;
  disabled?: boolean;
}) {
  return (
    <PageHeader
      size={full ? "default" : "display"}
      breadcrumbs={full ? undefined : [{ label: "Timetable", to: "/timetable" }, { label: "Master View" }]}
      title="Master Timetable"
      description="The whole school on one screen."
      actions={
        <>
          <SegmentedControl
            ariaLabel="View by"
            variant="surface"
            value={by}
            onChange={(v) => setBy(v as MasterBy)}
            options={[
              { value: "class", label: "By Class", icon: Users },
              { value: "teacher", label: "By Teacher", icon: UserRound },
              { value: "room", label: "By Room", icon: Building2 },
            ]}
          />
          <div className="flex items-center gap-1 rounded-pill bg-surface p-1 shadow-card" role="group" aria-label="Day">
            {SCHOOL_DAYS.map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={d === day}
                aria-label={`${DAY_LONG[d]}${d === today ? " (today)" : ""}`}
                onClick={() => setDay(d)}
                className={cn(
                  "relative inline-flex h-8 items-center rounded-pill px-3 text-sm font-medium transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                  d === day ? "bg-primary text-primary-foreground" : "text-fg hover:bg-surface-muted",
                )}
              >
                {DAY_SHORT[d]}
                {d === today && <span aria-hidden className={cn("absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-pill", d === day ? "bg-primary-foreground" : "bg-primary")} />}
              </button>
            ))}
          </div>
          <Button variant="outline" size="lg" shape="pill" onClick={onPrint} disabled={disabled}>
            <FileDown aria-hidden />
            Export PDF
          </Button>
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
