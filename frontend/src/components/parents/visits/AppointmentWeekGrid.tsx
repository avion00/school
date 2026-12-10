import { useState, type DragEvent } from "react";

import { useFormat } from "@/hooks/useFormat";
import { useBreakpoint } from "@/hooks/useMediaQuery";
import { cn } from "@/lib/utils";
import type { AppointmentRow } from "@/services/parentToolsService";

import { STATUS_STYLE } from "./statusStyle";

const START = 9 * 60;
const END = 16 * 60 + 30;
const STEP = 30;
const ROW_REM = 2.5;
const rows = Array.from({ length: (END - START) / STEP }, (_, i) => START + i * STEP);

const pad = (n: number) => String(n).padStart(2, "0");
const hhmm = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const minutes = (iso: string) => Number(iso.slice(11, 13)) * 60 + Number(iso.slice(14, 16));

/** Side-by-side lanes for appointments that overlap in time (different staff at once). */
function lanes(list: AppointmentRow[]) {
  const out = new Map<string, { lane: number; of: number }>();
  let group: { id: string; lane: number; end: number }[] = [];
  let groupEnd = -1;
  const flush = () => {
    const of = Math.max(1, ...group.map((g) => g.lane + 1));
    for (const g of group) out.set(g.id, { lane: g.lane, of });
    group = [];
  };
  for (const a of list) {
    const start = minutes(a.start);
    if (start >= groupEnd) {
      flush();
      groupEnd = -1;
    }
    const used = new Set(group.filter((g) => g.end > start).map((g) => g.lane));
    let lane = 0;
    while (used.has(lane)) lane++;
    group.push({ id: a.id, lane, end: minutes(a.end) });
    groupEnd = Math.max(groupEnd, minutes(a.end));
  }
  flush();
  return out;
}

/**
 * The school week (Sunday–Friday) by half hour. Blocks open the appointment;
 * upcoming ones can be dragged to a new time (the drawer's "Move" does the
 * same from the keyboard). On phones it becomes a list per day.
 */
export function AppointmentWeekGrid({
  days,
  today,
  now,
  appointments,
  onOpen,
  onMove,
}: {
  days: string[];
  today: string;
  now: string;
  appointments: AppointmentRow[];
  onOpen: (id: string) => void;
  onMove: (id: string, start: string, end: string) => void;
}) {
  const format = useFormat();
  const wide = useBreakpoint("md");
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const byDay = (d: string) => appointments.filter((a) => a.start.startsWith(d)).sort((a, b) => a.start.localeCompare(b.start));

  if (!wide) {
    return (
      <div className="space-y-4">
        {days.map((d) => (
          <section key={d} aria-label={format.date(d, { style: "full" })}>
            <h3 className={cn("mb-2 text-sm font-semibold", d === today ? "text-primary" : "text-fg")}>{format.date(d, { style: "weekdayDay" })}</h3>
            {byDay(d).length ? (
              <ul className="space-y-2">
                {byDay(d).map((a) => (
                  <li key={a.id}>
                    <Block a={a} onOpen={onOpen} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-fg-muted">No appointments</p>
            )}
          </section>
        ))}
      </div>
    );
  }

  const drop = (e: DragEvent, day: string, at: number) => {
    e.preventDefault();
    setOver(null);
    const id = e.dataTransfer.getData("text/plain") || dragging;
    setDragging(null);
    const a = appointments.find((x) => x.id === id);
    if (!a) return;
    const length = minutes(a.end) - minutes(a.start);
    const start = `${day}T${hhmm(at)}`;
    if (start === a.start) return;
    onMove(a.id, start, `${day}T${hhmm(at + length)}`);
  };

  return (
    <div className="scrollbar-auto overflow-x-auto" role="grid" aria-label="Appointments this week">
      <div className="grid min-w-[40rem] grid-cols-[3.5rem_repeat(6,minmax(0,1fr))]">
        <div role="row" className="contents">
          <span role="columnheader" aria-label="Time" />
          {days.map((d) => (
            <span key={d} role="columnheader" className={cn("pb-2 text-center text-xs font-medium", d === today ? "text-primary" : "text-fg-muted")}>
              {format.date(d, { style: "weekday" })}
              <span className={cn("ml-1 inline-flex h-6 min-w-6 items-center justify-center rounded-pill px-1 text-sm font-semibold tabular", d === today ? "bg-primary text-primary-foreground" : "text-fg")}>{format.date(d, { style: "day" })}</span>
            </span>
          ))}
        </div>
        <div className="relative" aria-hidden>
          {rows.map((m) => (
            <span key={m} className="block pr-2 text-right text-2xs tabular text-fg-muted" style={{ height: `${ROW_REM}rem` }}>
              {m % 60 === 0 ? format.time(`2000-01-01T${hhmm(m)}`) : ""}
            </span>
          ))}
        </div>
        {days.map((d) => (
          <div key={d} role="gridcell" aria-label={format.date(d, { style: "full" })} className={cn("relative border-l border-border/70", d === today && "bg-primary-soft/25")}>
            {rows.map((m) => {
              const key = `${d}|${m}`;
              const past = `${d}T${hhmm(m)}` < now;
              return (
                <div
                  key={m}
                  className={cn("border-b border-dashed border-border/60 transition-colors duration-fast", over === key && !past && "bg-primary-soft", m % 60 === 0 && "border-solid")}
                  style={{ height: `${ROW_REM}rem` }}
                  onDragOver={(e) => {
                    if (past || !dragging) return;
                    e.preventDefault();
                    setOver(key);
                  }}
                  onDragLeave={() => setOver((o) => (o === key ? null : o))}
                  onDrop={(e) => !past && drop(e, d, m)}
                />
              );
            })}
            {d === today && minutes(now) > START && minutes(now) < END && (
              <span aria-hidden className="pointer-events-none absolute inset-x-0 z-10 h-px bg-danger" style={{ top: `${((minutes(now) - START) / STEP) * ROW_REM}rem` }} />
            )}
            {(() => {
              const list = byDay(d);
              const lane = lanes(list);
              return list.map((a) => {
              const { lane: n, of } = lane.get(a.id) ?? { lane: 0, of: 1 };
              const top = ((Math.max(START, minutes(a.start)) - START) / STEP) * ROW_REM;
              const height = Math.max(ROW_REM * 0.8, ((minutes(a.end) - minutes(a.start)) / STEP) * ROW_REM - 0.15);
              const movable = (a.status === "confirmed") && a.start > now;
              return (
                <div
                  key={a.id}
                  className={cn("absolute z-[5] px-0.5 transition-opacity duration-fast", dragging === a.id && "opacity-40")}
                  style={{ top: `${top}rem`, height: `${height}rem`, left: `${(n / of) * 100}%`, width: `${100 / of}%` }}
                  draggable={movable}
                  onDragStart={(e) => {
                    e.dataTransfer.setData("text/plain", a.id);
                    e.dataTransfer.effectAllowed = "move";
                    setDragging(a.id);
                  }}
                  onDragEnd={() => {
                    setDragging(null);
                    setOver(null);
                  }}
                >
                  <Block a={a} onOpen={onOpen} compact movable={movable} />
                </div>
              );
              });
            })()}
          </div>
        ))}
      </div>
    </div>
  );
}

function Block({ a, onOpen, compact, movable }: { a: AppointmentRow; onOpen: (id: string) => void; compact?: boolean; movable?: boolean }) {
  const format = useFormat();
  const s = STATUS_STYLE[a.status];
  const child = a.parent.children[0];
  return (
    <button
      type="button"
      onClick={() => onOpen(a.id)}
      aria-label={`${format.time(`${a.start}:00`)}, ${a.parent.name}${child ? ` (${child.firstName}, ${child.label})` : ""}, with ${a.hostName}: ${a.purpose}. ${s.label}.${a.clash ? " Clashes with another appointment." : ""}`}
      className={cn(
        "flex h-full w-full flex-col overflow-hidden rounded-control border px-2 py-1 text-left text-2xs leading-tight shadow-sm transition-[box-shadow,transform] duration-fast hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
        s.block,
        movable && "cursor-grab active:cursor-grabbing",
        a.clash && "ring-2 ring-danger/60",
        !compact && "py-2 text-xs",
      )}
    >
      <span className="truncate font-semibold text-fg">{a.parent.name}</span>
      <span className="truncate">{child ? `${child.firstName} · ${child.label} · ` : ""}{a.purpose}</span>
      {!compact && <span className="truncate text-fg-muted">{format.time(`${a.start}:00`)} · {a.hostName}</span>}
    </button>
  );
}
