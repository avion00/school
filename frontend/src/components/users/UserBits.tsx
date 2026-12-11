import { Check, Minus } from "lucide-react";

import { useSession } from "@/components/access/useAccess";
import { PersonAvatar } from "@/components/ui/avatar";
import { StatusChip } from "@/components/ui/StatusChip";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { roleTone, USER_STATUS } from "@/components/users/meta";
import type { AccountStatus, RoleAssignment, User } from "@/types/access";

/** Role chips; the rest fold into "+1" (named in a tooltip). */
export function RoleChips({ roles, max = 1 }: { roles: RoleAssignment[]; max?: number }) {
  const book = useSession().roles;
  const named = roles.map((r) => book.find((x) => x.id === r.roleId)).filter((r): r is NonNullable<typeof r> => !!r);
  if (!named.length) return <span className="text-fg-muted">—</span>;
  // The most specific role leads (Class Teacher before Teacher).
  const ordered = [...named].sort((a, b) => Number(b.id === "class-teacher") - Number(a.id === "class-teacher"));
  const rest = ordered.slice(max);
  return (
    <span className="flex items-center gap-1">
      {ordered.slice(0, max).map((r) => (
        <StatusChip key={r.id} tone={roleTone(r)}>
          {r.name}
        </StatusChip>
      ))}
      {rest.length > 0 && (
        <Tooltip>
          <TooltipTrigger asChild>
            <span tabIndex={0} className="rounded-pill focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
              <StatusChip tone="neutral">
                +{rest.length}
                <span className="sr-only">: {rest.map((r) => r.name).join(", ")}</span>
              </StatusChip>
            </span>
          </TooltipTrigger>
          <TooltipContent>{rest.map((r) => r.name).join(", ")}</TooltipContent>
        </Tooltip>
      )}
    </span>
  );
}

export function UserStatusChip({ status, size }: { status: AccountStatus; size?: "sm" | "md" }) {
  const s = USER_STATUS[status];
  return (
    <StatusChip tone={s.tone} size={size} dot title={s.hint}>
      {s.label}
    </StatusChip>
  );
}

export function UserCell({ user }: { user: Pick<User, "name" | "username" | "avatar"> & { phone?: string | null } }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <PersonAvatar name={user.name} src={user.avatar} size="sm" className="shrink-0" />
      <span className="min-w-0">
        <span className="block truncate font-medium text-fg">{user.name}</span>
        <span className="block truncate text-xs text-fg-muted">
          {user.username}
          {user.phone ? ` · ${user.phone}` : ""}
        </span>
      </span>
    </span>
  );
}

/** A tick or a dash, never colour alone. */
export function TwoStepMark({ on }: { on: boolean }) {
  return (
    <span className="inline-flex">
      {on ? <Check className="h-4 w-4 text-success" aria-hidden /> : <Minus className="h-4 w-4 text-fg-muted" aria-hidden />}
      <span className="sr-only">{on ? "2-step on" : "2-step off"}</span>
    </span>
  );
}
