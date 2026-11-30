import { motion } from "framer-motion";
import { Link } from "react-router-dom";

import { PersonAvatar } from "@/components/ui/avatar";
import { DURATION, EASE_OUT } from "@/lib/motion";
import { cn } from "@/lib/utils";

export interface PodiumEntry {
  id: string;
  name: string;
  photoUrl?: string | null;
  /** "Science" */
  subtitle: string;
  /** "4.9/5" */
  value: string;
  to?: string;
}

const MEDAL = ["bg-accent-gold text-fg", "bg-border text-fg", "bg-accent-orange text-primary-foreground"] as const;
/** Stage variant: left to right 2 · 1 · 3, with the winner raised. */
const STAGE_ORDER = [1, 0, 2];
const STAGE_BLOCK = ["bg-accent-gold/20", "bg-surface-muted", "bg-accent-orange-soft"] as const;

/**
 * Top three side by side, each with a numbered medal, photo, name and score.
 * `variant="stage"` arranges them as a podium (2 · 1 · 3) that rises into place.
 */
export function PodiumCard({ entries, variant = "cards", className }: { entries: PodiumEntry[]; variant?: "cards" | "stage"; className?: string }) {
  if (variant === "stage") return <Stage entries={entries.slice(0, 3)} className={className} />;
  return (
    <ol className={cn("grid grid-cols-3 gap-3", className)}>
      {entries.slice(0, 3).map((e, i) => {
        const body = (
          <>
            <span aria-hidden className={cn("absolute -top-3 left-1/2 flex h-7 w-7 -translate-x-1/2 items-center justify-center rounded-pill text-xs font-bold ring-4 ring-surface", MEDAL[i])}>
              {i + 1}
            </span>
            <PersonAvatar name={e.name} src={e.photoUrl} size="xl" className="mt-3" />
            <span className="mt-2 line-clamp-1 text-sm font-semibold text-fg">{e.name}</span>
            <span className="line-clamp-1 text-xs text-fg-muted">{e.subtitle}</span>
            <span className="mt-auto pt-3 text-xl font-semibold tabular text-fg">{e.value}</span>
          </>
        );
        const cls = "relative flex h-full flex-col items-center rounded-tile bg-primary-soft px-2 pb-4 pt-4 text-center";
        return (
          <li key={e.id} aria-label={`Rank ${i + 1}: ${e.name}, ${e.value}`} className="pt-3">
            {e.to ? (
              <Link to={e.to} className={cn(cls, "transition-transform duration-normal hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60")}>
                {body}
              </Link>
            ) : (
              <div className={cls}>{body}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function Stage({ entries, className }: { entries: PodiumEntry[]; className?: string }) {
  return (
    <ol className={cn("grid grid-cols-3 items-end gap-1.5", className)}>
      {STAGE_ORDER.filter((rank) => entries[rank]).map((rank) => {
        const e = entries[rank];
        const first = rank === 0;
        const body = (
          <>
            <span className="relative">
              <PersonAvatar name={e.name} src={e.photoUrl} size={first ? "xl" : "lg"} />
              <span aria-hidden className={cn("absolute -bottom-2 left-1/2 flex h-6 w-6 -translate-x-1/2 items-center justify-center rounded-pill text-xs font-bold ring-2 ring-surface", MEDAL[rank])}>
                {rank + 1}
              </span>
            </span>
            <span className={cn("mt-1.5 flex w-full flex-col items-center rounded-t-tile px-1 pb-1.5 text-center", STAGE_BLOCK[rank], first ? "pt-3" : "pt-2.5")}>
              <span className="line-clamp-1 text-body font-semibold text-fg">{e.name}</span>
              <span className="line-clamp-1 text-xs text-fg">{e.subtitle}</span>
              <span className="text-xs font-medium tabular text-fg">{e.value}</span>
            </span>
          </>
        );
        const cls = "flex w-full flex-col items-center";
        return (
          <motion.li key={e.id} aria-label={`Rank ${rank + 1}: ${e.name}, ${e.value}`} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: DURATION.slow, ease: EASE_OUT, delay: first ? 0.16 : rank * 0.05 }}>
            {e.to ? (
              <Link to={e.to} className={cn(cls, "rounded-tile transition-transform duration-normal hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60")}>
                {body}
              </Link>
            ) : (
              <div className={cls}>{body}</div>
            )}
          </motion.li>
        );
      })}
    </ol>
  );
}
