import { ArrowLeftRight, Lock, MoveRight, Pencil, Plus, Trash2, Undo2, type LucideIcon } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";

import { formatWhen } from "@/components/teachers/meta";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { collapseOut } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { DraftChange } from "@/types/timetable";

const KIND_ICON: Record<DraftChange["kind"], LucideIcon> = { move: MoveRight, swap: ArrowLeftRight, add: Plus, remove: Trash2, edit: Pencil, lock: Lock };

/**
 * Unpublished changes, newest first. Each one can be undone (undoing an older
 * change also undoes the ones after it); "Discard all" drops the draft.
 */
export function ChangeList({
  changes,
  onUndo,
  onDiscardAll,
  busy,
  className,
}: {
  changes: DraftChange[];
  onUndo: (changeId: string) => void;
  onDiscardAll: () => void;
  busy?: boolean;
  className?: string;
}) {
  if (!changes.length) return <p className={cn("py-4 text-center text-sm text-fg-muted", className)}>No unpublished changes.</p>;
  const newest = [...changes].reverse();
  return (
    <div className={cn("space-y-3", className)}>
      <ol className="space-y-1.5" aria-label="Unpublished changes">
        <AnimatePresence initial={false}>
          {newest.map((c, i) => {
            const Icon = KIND_ICON[c.kind];
            const later = i;
            return (
              <motion.li key={c.id} layout variants={collapseOut} initial={false} animate="show" exit="exit" className="flex items-center gap-2.5 rounded-control border border-border/60 px-2.5 py-2">
                <Icon className="h-4 w-4 shrink-0 text-fg-muted" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-fg">{c.label}</p>
                  <p className="text-2xs text-fg-muted">{formatWhen(c.at)}</p>
                </div>
                <IconButton
                  icon={Undo2}
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  label={later ? `Undo "${c.label}" and the ${later} ${later === 1 ? "change" : "changes"} after it` : `Undo "${c.label}"`}
                  onClick={() => onUndo(c.id)}
                />
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ol>
      <Button variant="ghost" size="sm" className="text-danger" disabled={busy} onClick={onDiscardAll}>
        Discard all
      </Button>
    </div>
  );
}
