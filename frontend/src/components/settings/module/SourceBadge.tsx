import { Lock } from "lucide-react";

import { StatusChip } from "@/components/ui/StatusChip";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useSession } from "@/components/access/useAccess";
import type { SettingSource } from "@/types/settings";

/** Where a value comes from: "School default", "Set for Teachers" or "Your preference". */
export function SourceBadge({ source, roleId, enforced }: { source: SettingSource; roleId?: string; enforced?: string }) {
  const { roles } = useSession();
  if (source === "enforced" || enforced) return <EnforcedBadge note={enforced ?? "Set by platform"} />;
  if (source === "user") return <StatusChip tone="brand">Your preference</StatusChip>;
  if (source === "role") return <StatusChip tone="info">Set for {roles.find((r) => r.id === roleId)?.plural ?? "your role"}</StatusChip>;
  if (source === "platform") return <StatusChip tone="neutral">Platform default</StatusChip>;
  return <StatusChip tone="neutral">School default</StatusChip>;
}

/** "Set by platform (min 10)" with a lock: the platform holds this value; a school may only be stricter. */
export function EnforcedBadge({ note }: { note: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} className="inline-flex rounded-pill focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <StatusChip tone="warning">
            <Lock aria-hidden className="h-3 w-3" />
            {note}
          </StatusChip>
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs">The platform sets this for every school. A school may choose a stricter value, not a weaker one.</TooltipContent>
    </Tooltip>
  );
}
