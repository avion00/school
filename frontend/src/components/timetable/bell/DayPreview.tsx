/** Bell Schedule › Day Preview: the day drawn to scale, updating as rows change. */
import { useReducedMotion } from "framer-motion";

import { Card } from "@/components/ui/card";
import { formatTime, toMinutes } from "@/lib/attendance";
import { dayTotals } from "@/lib/scheduler/bell";
import { cn } from "@/lib/utils";
import type { Slot } from "@/types/timetable";

const HEIGHT = 560;

const duration = (m: number) => `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;

export function DayPreview({ slots, nowMinutes, appliesToday }: { slots: Slot[]; /** Minutes since midnight, when this schedule runs today. */ nowMinutes: number | null; appliesToday: boolean }) {
  const reduce = useReducedMotion();
  const ordered = [...slots].sort((a, b) => a.order - b.order).filter((s) => toMinutes(s.end) > toMinutes(s.start));
  const totals = dayTotals(ordered);
  const start = ordered.length ? Math.min(...ordered.map((s) => toMinutes(s.start))) : 0;
  const end = ordered.length ? Math.max(...ordered.map((s) => toMinutes(s.end))) : 1;
  const span = Math.max(1, end - start);
  const y = (m: number) => ((m - start) / span) * HEIGHT;
  const showNow = appliesToday && nowMinutes !== null && nowMinutes >= start && nowMinutes <= end;
  let period = 0;
  let lastLabel = -100;
  const anim = reduce ? "" : "transition-[top,height] duration-base ease-out";

  return (
    <Card title="Day Preview" subtitle={appliesToday ? "Runs today" : "To scale"} bodyClassName="space-y-4">
      <div className="relative ml-16" style={{ height: HEIGHT }} role="list" aria-label="The day, to scale">
        {ordered.map((s) => {
          const top = y(toMinutes(s.start));
          const h = Math.max(14, y(toMinutes(s.end)) - top - 2);
          const cls = s.type === "class";
          if (cls) period++;
          const label = cls ? `P${period}` : s.name;
          return (
            <div key={s.id} role="listitem" aria-label={`${s.name}, ${formatTime(s.start)} to ${formatTime(s.end)}`} className={cn("absolute inset-x-0", anim)} style={{ top, height: h }}>
              {(() => {
                // Skip a time label that would collide with the one above it.
                if (top - lastLabel < 16) return null;
                lastLabel = top;
                return <span className="absolute -left-16 top-0 w-14 -translate-y-1/2 text-right text-2xs tabular text-fg-muted">{formatTime(s.start)}</span>;
              })()}
              <div
                className={cn(
                  "flex h-full items-center justify-between gap-2 overflow-hidden rounded-[0.5rem] px-3 text-xs",
                  cls ? "bg-primary-soft text-primary" : s.type === "break" || s.type === "lunch" ? "bg-hatch text-fg-muted" : "bg-surface-muted text-fg-muted",
                )}
              >
                <span className="truncate font-semibold">{label}</span>
                {h >= 22 && <span className="shrink-0 tabular opacity-80">{toMinutes(s.end) - toMinutes(s.start)} min</span>}
              </div>
            </div>
          );
        })}
        {ordered.length > 0 && <span className="absolute -left-16 w-14 translate-y-[-50%] text-right text-2xs tabular text-fg-muted" style={{ top: HEIGHT }}>{formatTime(ordered.at(-1)?.end ?? "")}</span>}
        {showNow && nowMinutes !== null && (
          <div className="pointer-events-none absolute -left-2 right-0 z-10 h-0.5 rounded-pill bg-danger" style={{ top: y(nowMinutes) }} aria-hidden>
            <span className="absolute -left-1 -top-[3px] h-2 w-2 rounded-pill bg-danger" />
            <span className="absolute right-0 -top-2.5 rounded-pill bg-danger px-1.5 text-2xs font-semibold text-danger-foreground">Now</span>
          </div>
        )}
      </div>
      <p className="border-t border-border pt-3 text-sm text-fg">
        <span className="font-semibold">{totals.periods} periods</span>
        <span className="text-fg-muted"> · {duration(totals.teachingMinutes)} teaching · ends {totals.end ? formatTime(totals.end) : "—"}</span>
      </p>
    </Card>
  );
}
