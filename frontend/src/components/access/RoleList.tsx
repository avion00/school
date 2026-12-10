/** The roles, as a vertical nav (wide screens) or a select (tablets and phones). */
import { useId } from "react";
import { Lock, Plus } from "lucide-react";

import { ROLE_TILE, roleIcon } from "@/components/access/roleStyles";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconTile } from "@/components/ui/IconTile";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SlidingHighlight } from "@/components/ui/SlidingHighlight";
import { cn } from "@/lib/utils";
import type { RoleSummary } from "@/types/access";
import { formatNumber } from "@/lib/format";

const users = (n: number) => `${formatNumber(n)} ${n === 1 ? "user" : "users"}`;

export function RoleList({ roles, active, onSelect, onNew }: { roles: RoleSummary[]; active: string; onSelect: (id: string) => void; onNew?: () => void }) {
  const group = useId();
  return (
    <>
      <div className="flex gap-2 lg:hidden">
        <PremiumSelect
          className="flex-1"
          aria-label="Role"
          value={active}
          onChange={onSelect}
          options={roles.map(({ role, users: n }) => ({ value: role.id, label: `${role.name} · ${users(n)}` }))}
        />
        {onNew && (
          <Button variant="outline-primary" shape="pill" onClick={onNew}>
            <Plus aria-hidden /> New Role
          </Button>
        )}
      </div>
      <Card className="hidden lg:sticky lg:top-4 lg:block">
        <nav aria-label="Roles" className="p-3">
          <ul className="relative isolate space-y-1">
            {roles.map(({ role, users: count }) => {
              const on = role.id === active;
              return (
                <li key={role.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(role.id)}
                    aria-current={on ? "page" : undefined}
                    className={cn(
                      "relative flex w-full items-center gap-3 rounded-tile px-3 py-2.5 text-left transition-colors duration-fast",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                      !on && "hover:bg-surface-muted",
                    )}
                  >
                    {on && (
                      <SlidingHighlight group={group} className="-z-10 rounded-tile bg-primary-soft">
                        <span className="absolute inset-y-2 left-0 w-1 rounded-pill bg-primary" />
                      </SlidingHighlight>
                    )}
                    <IconTile icon={roleIcon(role.id)} size="sm" className={ROLE_TILE[role.color]} />
                    <span className="min-w-0 flex-1">
                      <span className={cn("block truncate text-sm font-medium", on ? "text-primary" : "text-fg")}>{role.name}</span>
                      <span className="block text-xs text-fg-muted">{users(count)}</span>
                    </span>
                    {role.builtIn && (
                      <span title="Built-in role" className="text-fg-muted">
                        <Lock className="h-3.5 w-3.5" aria-hidden />
                        <span className="sr-only">Built-in role</span>
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
          {onNew && (
            <Button variant="outline-primary" shape="pill" className="mt-3 w-full" onClick={onNew}>
              <Plus aria-hidden /> New Role
            </Button>
          )}
        </nav>
      </Card>
    </>
  );
}
