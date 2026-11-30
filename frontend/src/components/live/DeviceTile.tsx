import { forwardRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Loader2, RotateCw } from "lucide-react";

import { LiveDot } from "@/components/live/Live";
import { Button } from "@/components/ui/button";
import { fastTransition } from "@/lib/motion";
import { cn } from "@/lib/utils";

export type DeviceTileStatus = "online" | "offline" | "restarting";

/**
 * Camera / gate device as a tile: a blurred placeholder scene (tokens only,
 * never a real image of people), a status dot, name and today's count. While
 * online a soft shimmer passes over it; offline it greys out and offers
 * Restart, which shows a spinner that morphs back into a green dot.
 */
export const DeviceTile = forwardRef<HTMLDivElement, {
  name: string;
  count: number;
  status: DeviceTileStatus;
  onRestart?: () => void;
  highlighted?: boolean;
  className?: string;
}>(function DeviceTile({ name, count, status, onRestart, highlighted, className }, ref) {
  const offline = status === "offline";
  return (
    <div
      ref={ref}
      tabIndex={highlighted ? -1 : undefined}
      className={cn("relative isolate h-36 overflow-hidden rounded-tile focus-visible:outline-none", highlighted && "ring-4 ring-primary/50", className)}
    >
      {/* Placeholder scene: sky, ground and a few blurred blocks. */}
      <div aria-hidden className={cn("absolute inset-0 -z-10 scale-110 blur-sm transition-opacity duration-normal", offline && "opacity-50 grayscale")}>
        <div className="absolute inset-0 bg-gradient-to-b from-info-soft via-surface-muted to-primary-light/50" />
        <div className="absolute bottom-6 left-4 h-16 w-1/3 rounded-sm bg-surface/80" />
        <div className="absolute bottom-6 left-2/5 h-20 w-1/4 rounded-sm bg-surface/70" />
        <div className="absolute bottom-6 right-3 h-12 w-1/4 rounded-sm bg-fg-muted/30" />
        <div className="absolute inset-x-0 bottom-0 h-8 bg-primary-mid/40" />
      </div>
      {status === "online" && <div aria-hidden className="bg-shimmer absolute inset-0 -z-10 opacity-40" />}
      <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-primary-dark/85 via-primary-dark/20 to-transparent" />

      <div className="flex h-full items-end justify-between gap-2 p-3 text-primary-foreground">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <AnimatePresence mode="wait" initial={false}>
              <motion.span key={status} initial={{ opacity: 0, scale: 0.5 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.5 }} transition={fastTransition} className="flex">
                {status === "restarting" ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden /> : <LiveDot tone={offline ? "danger" : "success"} pulse={!offline} />}
              </motion.span>
            </AnimatePresence>
            <span className="truncate">{name}</span>
          </p>
          <p className="text-xs opacity-90" aria-live="polite">
            {status === "restarting" ? "Restarting…" : offline ? `Offline • ${count} today` : `${count} today`}
          </p>
        </div>
        {(offline || status === "restarting") && onRestart && (
          <Button size="sm" shape="pill" variant="outline" className="border-transparent bg-attendance-absent-soft text-attendance-absent hover:bg-attendance-absent-soft/80" onClick={onRestart} loading={status === "restarting"} aria-label={`Restart ${name}`}>
            {status !== "restarting" && <RotateCw aria-hidden />}
            Restart
          </Button>
        )}
      </div>
    </div>
  );
});
