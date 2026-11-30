import type { ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlarmClock, Check, MapPin, UserX } from "lucide-react";

import { PersonAvatar } from "@/components/ui/avatar";
import { ClassChip } from "@/components/ui/ClassChip";
import { MethodChip, type CheckInMethodKind } from "@/components/ui/MethodChip";
import { StatusChip } from "@/components/ui/StatusChip";
import { listItemIn } from "@/lib/motion";
import { cn } from "@/lib/utils";

export interface FeedEvent {
  id: string;
  name: string;
  photoUrl: string | null;
  /** "8A"; omitted for unknown faces. */
  classLabel?: string;
  method: CheckInMethodKind;
  location: string;
  /** Display time ("8:54:12 AM"). */
  time: string;
  result: "on-time" | "late" | "unknown";
}

/**
 * Live event list (check-ins): avatar, name, class, method, place and time,
 * with an On time / Late / Unknown chip. New rows slide in from the top and
 * the newest is tinted; unknown rows get an action (e.g. Review). Updates
 * are announced politely.
 */
export function LiveFeedList({
  events,
  renderAction,
  label = "Live check-ins",
  className,
}: {
  events: FeedEvent[];
  /** Extra control for a row (e.g. "Review" on unknown faces). */
  renderAction?: (event: FeedEvent) => ReactNode;
  label?: string;
  className?: string;
}) {
  return (
    <ul aria-label={label} aria-live="polite" aria-relevant="additions" className={cn("space-y-1", className)}>
      <AnimatePresence initial={false}>
        {events.map((e, i) => (
          <motion.li
            key={e.id}
            layout="position"
            variants={listItemIn}
            initial="hidden"
            animate="show"
            exit="exit"
            className={cn("flex flex-wrap items-center gap-x-4 gap-y-2 rounded-tile px-3 py-2.5", i === 0 ? "bg-primary-soft" : "border-b border-border last:border-b-0")}
          >
            <PersonAvatar name={e.name} src={e.photoUrl} size="lg" />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2">
                <span className={cn("truncate text-sm font-semibold", e.result === "unknown" ? "text-fg-muted" : "text-fg")}>{e.name}</span>
                {e.classLabel && <ClassChip label={e.classLabel} className="bg-attendance-present-soft text-attendance-present" />}
                <MethodChip method={e.method} bare className="text-fg-muted" />
              </p>
              <p className="mt-0.5 flex items-center gap-1 text-xs text-fg-muted">
                <MapPin className="h-3 w-3" aria-hidden />
                {e.location} • <span className="tabular">{e.time}</span>
              </p>
            </div>
            <div className="flex items-center gap-2">
              {e.result === "on-time" && (
                <StatusChip tone="present" size="md" className="gap-1.5">
                  On time
                  <Check className="h-3.5 w-3.5" aria-hidden />
                </StatusChip>
              )}
              {e.result === "late" && (
                <StatusChip tone="late" size="md" className="gap-1.5">
                  <AlarmClock className="h-3.5 w-3.5" aria-hidden />
                  Late
                </StatusChip>
              )}
              {e.result === "unknown" && (
                <StatusChip tone="absent" size="md" className="gap-1.5">
                  <UserX className="h-3.5 w-3.5" aria-hidden />
                  Unknown
                </StatusChip>
              )}
              {renderAction?.(e)}
            </div>
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}
