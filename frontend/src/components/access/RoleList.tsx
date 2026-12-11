/** The roles, as a vertical nav (wide screens) or a select (tablets and phones). */
import { useId } from "react";
import { Plus } from "lucide-react";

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
  const groups = [
    { label: "Built-in", items: roles.filter((r) => r.role.builtIn) },
    { label: "Custom", items: roles.filter((r) => !r.role.builtIn) },
  ].filter((g) => g.items.length > 0);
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
          <div className="flex items-baseline justify-between px-3 pb-2 pt-1">
            <h2 className="text-sm font-semibold text-fg">Roles</h2>
            <span className="text-xs tabular-nums text-fg-muted">{roles.length}</span>
          </div>
          {groups.map(({ label, items }) => (
            <div key={label} className="mt-2 first:mt-0">
              <p className="px-3 pb-1.5 pt-2 text-[11px] font-semibold uppercase tracking-wider text-fg-muted">{label}</p>
              <ul className="relative isolate space-y-0.5">
                {items.map(({ role, users: count }) => {
                  const on = role.id === active;
                  return (
                    <li key={role.id}>
                      <button
                        type="button"
                        onClick={() => onSelect(role.id)}
                        aria-current={on ? "page" : undefined}
                        className={cn(
                          "relative flex w-full items-center gap-3 rounded-tile px-3 py-2 text-left transition-colors duration-fast",
                          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                          !on && "hover:bg-surface-muted",
                        )}
                      >
                        {on && <SlidingHighlight group={group} className="-z-10 rounded-tile bg-primary-soft" />}
                        <IconTile icon={roleIcon(role.id)} size="sm" className={ROLE_TILE[role.color]} />
                        <span className={cn("min-w-0 flex-1 truncate text-sm font-medium", on ? "text-primary" : "text-fg")}>{role.name}</span>
                        <span
                          className={cn(
                            "min-w-7 rounded-pill px-2 py-0.5 text-center text-xs font-medium tabular-nums transition-colors duration-fast",
                            on ? "bg-primary text-primary-foreground" : "bg-surface-muted text-fg-muted",
                          )}
                          title={users(count)}
                        >
                          {formatNumber(count)}
                          <span className="sr-only"> {count === 1 ? "user" : "users"}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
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
