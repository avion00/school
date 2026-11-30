import { Settings2 } from "lucide-react";

import { StatusChip } from "@/components/ui/StatusChip";
import { cn } from "@/lib/utils";

/** The green "⚙ Auto" chip for things automation did, with the rule or source that did it. */
export function AutoChip({ rule, label = "Rule", className }: { rule?: string; /** "Rule" (default) or "Source". */ label?: string; className?: string }) {
  return (
    <span className={cn("flex flex-wrap items-center gap-1.5 text-xs text-fg-muted", className)}>
      <StatusChip tone="success">
        <Settings2 className="h-3 w-3" aria-hidden />
        Auto
      </StatusChip>
      {rule && <span>{label}: {rule}</span>}
    </span>
  );
}
