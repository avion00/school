import { CheckCircle2, X, type LucideIcon } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";

import { useAllowed } from "@/components/access/useAccess";

import { IconButton } from "@/components/ui/icon-button";
import type { Permission } from "@/lib/access/permissions";
import { slideUp } from "@/lib/motion";
import { cn } from "@/lib/utils";

export interface BulkAction {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  tone?: "default" | "danger";
  /** Hidden from users without it. */
  permission?: Permission;
}

/**
 * Dark pill that slides in while rows are selected:
 * "✓ 2 selected · Promote · Generate ID Card · Send Message · Delete  ✕".
 * Announced to screen readers when the count changes.
 */
export function BulkActionBar({
  count,
  actions,
  onClear,
  className,
}: {
  count: number;
  actions: BulkAction[];
  onClear: () => void;
  className?: string;
}) {
  const allowed = useAllowed();
  return (
    <AnimatePresence>
      {count > 0 && (
        <motion.div
          variants={slideUp}
          initial="hidden"
          animate="show"
          exit="exit"
          className={cn("flex items-center gap-2", className)}
          role="region"
          aria-label="Bulk actions"
        >
          <div className="flex min-w-0 items-center overflow-x-auto rounded-pill bg-primary-dark p-1 text-primary-foreground shadow-pop scrollbar-none">
            <span className="flex shrink-0 items-center gap-2 px-3 text-body font-medium" aria-live="polite">
              <CheckCircle2 className="h-[1.125rem] w-[1.125rem]" aria-hidden />
              {count} selected
            </span>
            {allowed(actions).map((a) => (
              <button
                key={a.label}
                type="button"
                onClick={a.onClick}
                className={cn(
                  "flex h-9 shrink-0 items-center gap-2 rounded-pill border-l border-primary-foreground/15 px-3.5 text-body font-medium transition-colors duration-fast",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-foreground/70",
                  a.tone === "danger" ? "hover:bg-danger/90" : "hover:bg-primary-foreground/10",
                )}
              >
                <a.icon className={cn("h-4 w-4", a.tone === "danger" && "text-danger-soft")} aria-hidden />
                {a.label}
              </button>
            ))}
          </div>
          <IconButton icon={X} label="Clear selection" variant="surface" size="sm" onClick={onClear} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
