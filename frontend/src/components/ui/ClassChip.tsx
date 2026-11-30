import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/** One class/section label ("8A"). */
export function ClassChip({ label, className }: { label: string; className?: string }) {
  return (
    <span className={cn("inline-flex h-6 items-center rounded-pill bg-surface-muted px-2.5 text-xs font-medium text-fg", className)}>
      {label}
    </span>
  );
}

/**
 * Classes a person teaches, as one segmented pill: "8A | 9B | 10A +2".
 * Extra classes are listed in a tooltip.
 */
export function ClassBubbleGroup({ classes, max = 3, className }: { classes: string[]; max?: number; className?: string }) {
  if (!classes.length) return <span className="text-body text-fg-muted">—</span>;
  const shown = classes.slice(0, max);
  const rest = classes.slice(max);
  return (
    <span
      className={cn("inline-flex h-7 items-center divide-x divide-border rounded-pill bg-surface-muted text-xs font-medium text-fg", className)}
      aria-label={`Classes ${classes.join(", ")}`}
    >
      {shown.map((c) => (
        <span key={c} className="px-2" aria-hidden>
          {c}
        </span>
      ))}
      {rest.length > 0 && (
        <Tooltip>
          <TooltipTrigger asChild>
            <span tabIndex={0} className="cursor-default rounded-r-pill px-2 text-fg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
              +{rest.length}
            </span>
          </TooltipTrigger>
          <TooltipContent>{rest.join(", ")}</TooltipContent>
        </Tooltip>
      )}
    </span>
  );
}
