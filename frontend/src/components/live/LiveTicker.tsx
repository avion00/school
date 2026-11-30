import { useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Pause, Play } from "lucide-react";

import { LiveBadge } from "@/components/live/Live";
import { IconButton } from "@/components/ui/icon-button";
import { fastTransition, MARQUEE_SECONDS_PER_ITEM } from "@/lib/motion";
import { cn } from "@/lib/utils";

export interface TickerItem {
  id: string;
  /** What the strip shows. */
  node: ReactNode;
  /** Plain text for screen readers ("Aarav Thapa, 8A, Face ID, 8:52 AM, on time"). */
  text: string;
}

/**
 * Thin full-width bar of recent live events: a Live badge and a smooth,
 * continuous marquee (GPU transform). Hover or focus pauses it, and so does
 * the pause button; with reduced motion it becomes a static, one-line list.
 * New items fade in; the newest is announced politely to screen readers.
 */
export function LiveTicker({
  items,
  label = "Live check-ins",
  action,
  className,
}: {
  items: TickerItem[];
  label?: string;
  /** Right edge (e.g. a ⋯ link to the live monitor). */
  action?: ReactNode;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const [paused, setPaused] = useState(false);
  const moving = !reduce && items.length > 2;
  const duration = `${Math.max(20, items.length * MARQUEE_SECONDS_PER_ITEM)}s`;

  // Moving: every item ends with a divider, so both copies are the same width and the loop is seamless.
  const row = (copy: number) =>
    items.map((item, i) => (
      <motion.li
        key={`${copy}-${item.id}`}
        initial={copy === 0 ? { opacity: 0 } : false}
        animate={{ opacity: 1 }}
        transition={fastTransition}
        className="flex shrink-0 items-center whitespace-nowrap text-body text-fg"
      >
        {!moving && i > 0 && <span aria-hidden className="mx-4 h-4 w-px bg-border" />}
        {item.node}
        {moving && <span aria-hidden className="mx-4 h-4 w-px bg-border" />}
      </motion.li>
    ));

  return (
    <section aria-label={label} className={cn("flex h-11 items-center gap-3 rounded-pill border border-border/60 bg-surface pl-2 pr-1.5 shadow-card", className)}>
      <LiveBadge />
      <div role="marquee" className="marquee-host relative min-w-0 flex-1 overflow-hidden" tabIndex={moving ? 0 : undefined} aria-label={moving ? `${label} (scrolling; focus or hover to pause)` : undefined}>
        {items.length === 0 ? (
          <p className="truncate text-body text-fg-muted">Waiting for the first check-in…</p>
        ) : moving ? (
          <ul aria-hidden className="animate-marquee flex w-max" data-paused={paused} style={{ ["--marquee-duration" as string]: duration }}>
            <AnimatePresence initial={false}>{row(0)}</AnimatePresence>
            {row(1)}
          </ul>
        ) : (
          <ul className="flex">
            <AnimatePresence initial={false}>{row(0)}</AnimatePresence>
          </ul>
        )}
        {/* Readable list for assistive tech (the moving copy is hidden). */}
        {moving && (
          <ul className="sr-only">
            {items.map((i) => (
              <li key={i.id}>{i.text}</li>
            ))}
          </ul>
        )}
        <p className="sr-only" aria-live="polite">
          {items[0]?.text ?? ""}
        </p>
      </div>
      {moving && <IconButton size="sm" icon={paused ? Play : Pause} label={paused ? "Resume ticker" : "Pause ticker"} onClick={() => setPaused((p) => !p)} />}
      {action}
    </section>
  );
}
