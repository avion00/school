import { PersonAvatar, type AvatarSize } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

export interface AvatarGroupItem {
  id: string | number;
  name: string;
  imageUrl?: string;
}

const OVERLAP: Record<AvatarSize, string> = {
  xs: "-ml-1.5",
  sm: "-ml-2",
  md: "-ml-2.5",
  lg: "-ml-3",
  xl: "-ml-4",
  "2xl": "-ml-5",
};

const COUNTER: Record<AvatarSize, string> = {
  xs: "h-6 min-w-6 text-2xs",
  sm: "h-8 min-w-8 text-2xs",
  md: "h-9 min-w-9 text-xs",
  lg: "h-11 min-w-11 text-sm",
  xl: "h-14 min-w-14 text-base",
  "2xl": "h-20 min-w-20 text-lg",
};

/** Overlapping avatar stack with a "+N" counter. For a hover-animated version see components/motion/AvatarGroupHover. */
export function AvatarGroup({
  items,
  maxVisible = 4,
  size = "md",
  className,
}: {
  items: AvatarGroupItem[];
  maxVisible?: number;
  size?: AvatarSize;
  className?: string;
}) {
  const visible = items.slice(0, maxVisible);
  const overflow = items.length - visible.length;

  return (
    <div className={cn("flex items-center", className)} aria-label={items.map((i) => i.name).join(", ")}>
      {visible.map((item, i) => (
        <PersonAvatar
          key={item.id}
          name={item.name}
          src={item.imageUrl}
          size={size}
          ring
          className={cn(i > 0 && OVERLAP[size])}
        />
      ))}
      {overflow > 0 && (
        <span
          className={cn(
            "flex shrink-0 items-center justify-center rounded-pill bg-surface-muted px-1 font-medium text-fg-muted ring-2 ring-surface",
            COUNTER[size],
            OVERLAP[size],
          )}
        >
          +{overflow}
        </span>
      )}
    </div>
  );
}
