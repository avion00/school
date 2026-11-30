import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Check, Sparkles, UserRound } from "lucide-react";

import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { StatusChip } from "@/components/ui/StatusChip";
import { formatClock } from "@/lib/teachers";
import { listItemIn } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { Substitution } from "@/types/teacher";

/**
 * The day's substitutions in period order: time on the rail, the class, who
 * is absent → who covers. Open periods show a "✨ Suggest a Substitute"
 * action that lets the automation pick the best free teacher.
 */
export function SubstitutionTimeline({
  items,
  onSuggest,
  suggesting,
  limit,
}: {
  items: Substitution[];
  onSuggest: (id: string) => void;
  /** Id currently being filled. */
  suggesting?: string | null;
  /** Show at most this many (the rest are behind "View all"). */
  limit?: number;
}) {
  const shown = limit ? items.slice(0, limit) : items;
  const firstOpen = items.find((s) => !s.substituteId);
  return (
    <div className="space-y-3">
      <ol className="relative">
        <AnimatePresence initial={false}>
          {shown.map((s, i) => {
            const open = !s.substituteId;
            return (
              <motion.li key={s.id} layout variants={listItemIn} initial="hidden" animate="show" className="relative flex gap-4">
                <div className="w-16 shrink-0 pt-3 text-right text-xs tabular text-fg-muted">{formatClock(s.period.start)}</div>
                <div className="relative flex w-3 shrink-0 justify-center">
                  {i < shown.length - 1 && <span aria-hidden className="absolute bottom-0 top-4 w-px bg-border" />}
                  {i > 0 && <span aria-hidden className="absolute top-0 h-4 w-px bg-border" />}
                  <span aria-hidden className={cn("relative z-10 mt-3 h-2.5 w-2.5 rounded-pill ring-4 ring-surface", open ? "bg-warning" : "bg-primary")} />
                </div>
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3 pb-4">
                  <PersonAvatar name={s.absentTeacherName} src={s.absentPhotoUrl} size="md" />
                  <ArrowRight className="h-4 w-4 shrink-0 text-fg-muted" aria-hidden />
                  {s.substituteName ? (
                    <PersonAvatar name={s.substituteName} src={s.substitutePhotoUrl} size="md" />
                  ) : (
                    <span className="flex h-9 w-9 items-center justify-center rounded-pill bg-surface-muted text-fg-muted">
                      <UserRound className="h-4 w-4" aria-hidden />
                    </span>
                  )}
                  <div className="min-w-[8rem] flex-1">
                    <p className="truncate text-sm font-semibold text-fg">
                      P{s.period.number} · {s.sectionShort} {s.subjectName}
                    </p>
                    <p className="truncate text-xs text-fg-muted">
                      {s.substituteName ? `${s.absentTeacherName} → ${s.substituteName}` : "No substitute assigned yet"}
                    </p>
                  </div>
                  {open ? (
                    <span className="ml-auto flex items-center gap-2">
                      <StatusChip tone="warning">Pending</StatusChip>
                      <Button variant="ai-outline" size="xs" shape="pill" loading={suggesting === s.id} onClick={() => onSuggest(s.id)} aria-label={`Suggest a substitute for P${s.period.number} ${s.sectionShort}`}>
                        {suggesting !== s.id && <Sparkles aria-hidden />}
                        Suggest
                      </Button>
                    </span>
                  ) : (
                    <StatusChip tone="success" appearance="outline">
                      <Check className="h-3 w-3" aria-hidden />
                      Notified
                    </StatusChip>
                  )}
                </div>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ol>
      {firstOpen && (
        <Button
          variant="ai-outline"
          shape="pill"
          className="w-full justify-between"
          loading={suggesting === firstOpen.id}
          onClick={() => onSuggest(firstOpen.id)}
        >
          <span className="flex items-center gap-2">
            {suggesting !== firstOpen.id && <Sparkles aria-hidden />}
            Suggest a Substitute for P{firstOpen.period.number} · {firstOpen.sectionShort}
          </span>
          <ArrowRight aria-hidden />
        </Button>
      )}
    </div>
  );
}
