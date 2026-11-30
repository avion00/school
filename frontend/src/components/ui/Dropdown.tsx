import { Fragment, type ReactNode } from "react";
import { Check, type LucideIcon } from "lucide-react";

import { useAllowed } from "@/components/access/useAccess";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Permission } from "@/lib/access/permissions";
import { cn } from "@/lib/utils";

export interface DropdownItem<T extends string = string> {
  value: T;
  label: string;
  icon?: LucideIcon;
  tone?: "default" | "danger";
  /** Draws a separator above this item. */
  separated?: boolean;
  /** Hidden from users without it. */
  permission?: Permission;
}

/**
 * Menu attached to any trigger element. Pass `value` to show a check on the
 * selected item (select-style dropdown). Opens with a scale + fade from its
 * origin (motion.css .t-menu) and is fully keyboard-navigable (Radix).
 */
export function Dropdown<T extends string>({
  trigger,
  items,
  onSelect,
  value,
  label,
  align = "end",
  className,
}: {
  trigger: ReactNode;
  items: DropdownItem<T>[];
  onSelect: (value: T) => void;
  value?: T;
  /** Optional heading inside the menu. */
  label?: string;
  align?: "start" | "center" | "end";
  className?: string;
}) {
  const allowed = useAllowed();
  const shown = allowed(items);
  // Nothing this user may do: no menu at all.
  if (!shown.length) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      <DropdownMenuContent align={align} className={cn("min-w-[10rem]", className)}>
        {label && <DropdownMenuLabel className="text-xs font-medium text-fg-muted">{label}</DropdownMenuLabel>}
        {shown.map((item) => {
          const Icon = item.icon;
          return (
            <Fragment key={item.value}>
              {item.separated && <DropdownMenuSeparator />}
              <DropdownMenuItem
                onSelect={() => onSelect(item.value)}
                className={cn(
                  "rounded-control",
                  item.tone === "danger" && "text-danger focus:bg-danger-soft focus:text-danger",
                )}
              >
                {Icon && <Icon aria-hidden />}
                <span className="flex-1">{item.label}</span>
                {value !== undefined && (
                  <Check aria-hidden className={cn("text-primary", item.value === value ? "opacity-100" : "opacity-0")} />
                )}
              </DropdownMenuItem>
            </Fragment>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
