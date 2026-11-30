import { cn } from "@/lib/utils";

/**
 * The "Now" marker of a timetable: a vertical line at `x` (px from the grid's
 * left edge) with a time pill on top, from `top` for `height` px (to the
 * bottom when no height). Moves with `transform` only, so it glides as the
 * clock ticks (instant with reduced motion).
 */
export function NowLine({ x, label, top = 0, height, className }: { x: number; label: string; top?: number; height?: number; className?: string }) {
  return (
    <div
      aria-hidden
      className={cn("pointer-events-none absolute left-0 z-10 w-0 transition-transform duration-slow ease-out motion-reduce:transition-none", height === undefined && "bottom-0", className)}
      style={{ top, height, transform: `translateX(${x}px)` }}
    >
      <span className="absolute -top-2.5 left-0 -translate-x-1/2 whitespace-nowrap rounded-pill bg-danger px-1.5 py-0.5 text-2xs font-semibold text-primary-foreground shadow-card">
        {label}
      </span>
      <span className="absolute bottom-0 left-0 top-2 w-0.5 -translate-x-1/2 rounded-pill bg-danger" />
    </div>
  );
}
