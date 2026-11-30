import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";
import type { ChipTone } from "@/components/ui/StatusChip";

const TONE: Record<ChipTone, string> = {
  brand: "bg-primary-soft text-primary",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
  info: "bg-info-soft text-info",
  neutral: "bg-surface-muted text-fg-muted",
  violet: "bg-accent-violet-soft text-accent-violet",
  orange: "bg-accent-orange-soft text-accent-orange",
  ai: "bg-ai-light text-ai",
  present: "bg-attendance-present-soft text-attendance-present",
  late: "bg-attendance-late-soft text-attendance-late",
  absent: "bg-attendance-absent-soft text-attendance-absent",
  excused: "bg-attendance-excused-soft text-attendance-excused",
  holiday: "bg-attendance-holiday-soft text-attendance-holiday",
};

const SIZE = {
  sm: "h-8 w-8 rounded-control [&_svg]:size-4",
  md: "h-10 w-10 rounded-tile [&_svg]:size-5",
  lg: "h-12 w-12 rounded-tile [&_svg]:size-6",
} as const;

/** Tinted square (or circle) holding an icon. */
export function IconTile({
  icon: Icon,
  tone = "brand",
  size = "md",
  round,
  className,
}: {
  icon: LucideIcon;
  tone?: ChipTone;
  size?: keyof typeof SIZE;
  round?: boolean;
  className?: string;
}) {
  return (
    <span className={cn("flex shrink-0 items-center justify-center", SIZE[size], TONE[tone], round && "rounded-pill", className)}>
      <Icon aria-hidden />
    </span>
  );
}
