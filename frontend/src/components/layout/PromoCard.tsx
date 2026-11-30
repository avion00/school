import type { LucideIcon } from "lucide-react";

import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** Small dark-pattern call-to-action card (sidebar "Parent App" promo). */
export function PromoCard({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action: { label: string; icon?: LucideIcon; onClick: () => void };
  className?: string;
}) {
  const ActionIcon = action.icon;
  return (
    <Card variant="dark-pattern" className={cn("rounded-tile", className)}>
      <div className="flex flex-col gap-3 p-4">
        <Icon className="h-5 w-5 text-primary-foreground" aria-hidden />
        <p className="text-sm font-medium leading-snug text-primary-foreground">
          {title}
          {description && <span className="block font-normal text-primary-foreground/85">{description}</span>}
        </p>
        <button
          type="button"
          onClick={action.onClick}
          className={cn(
            "flex h-9 items-center justify-center gap-2 rounded-pill bg-primary-mid text-body font-medium text-primary-foreground",
            "transition-[background-color,transform] duration-fast ease-out hover:bg-primary active:scale-[0.97]",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-foreground/70",
          )}
        >
          {ActionIcon && <ActionIcon className="h-4 w-4" aria-hidden />}
          {action.label}
        </button>
      </div>
    </Card>
  );
}
