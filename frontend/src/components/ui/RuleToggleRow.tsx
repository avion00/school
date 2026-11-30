import { useId, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

import type { ChipTone } from "@/components/ui/StatusChip";
import { IconTile } from "@/components/ui/IconTile";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

/**
 * Setting row: icon, title, optional description and an on/off switch named
 * by the title (automation rules, attendance methods, notification options).
 */
export function RuleToggleRow({
  icon,
  iconTone = "brand",
  title,
  description,
  checked,
  onCheckedChange,
  disabled,
  divided = true,
  className,
}: {
  icon?: LucideIcon;
  iconTone?: ChipTone;
  title: ReactNode;
  description?: ReactNode;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  divided?: boolean;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={cn("flex items-center gap-3 py-3", divided && "border-b border-border last:border-b-0", className)}>
      {icon && <IconTile icon={icon} tone={iconTone} size="sm" />}
      <div className="min-w-0 flex-1">
        <p id={`${id}-t`} className="text-sm font-medium text-fg">
          {title}
        </p>
        {description && (
          <p id={`${id}-d`} className="text-xs text-fg-muted">
            {description}
          </p>
        )}
      </div>
      <Switch checked={checked} onCheckedChange={onCheckedChange} disabled={disabled} aria-labelledby={`${id}-t`} size="md" />
    </div>
  );
}
