import { PRESENCE, type PresenceKind } from "@/components/live/presence";
import { StatusChip } from "@/components/ui/StatusChip";
import { cn } from "@/lib/utils";

const DOT_TONE = {
  success: "bg-success",
  danger: "bg-danger",
  warning: "bg-warning",
  ai: "bg-ai",
  brand: "bg-primary",
  neutral: "bg-fg-muted",
} as const;

export type LiveDotTone = keyof typeof DOT_TONE;

/**
 * Pulsing status dot ("live", "online"). The pulse is a scaled, fading ring
 * (transform + opacity) and stops for reduced-motion users.
 */
export function LiveDot({
  tone = "success",
  pulse = true,
  size = "sm",
  className,
}: {
  tone?: LiveDotTone;
  pulse?: boolean;
  size?: "xs" | "sm" | "md";
  className?: string;
}) {
  const box = size === "xs" ? "h-1.5 w-1.5" : size === "md" ? "h-3 w-3" : "h-2 w-2";
  return (
    <span aria-hidden className={cn("relative inline-flex shrink-0", box, className)}>
      {pulse && <span className={cn("absolute inset-0 animate-ping rounded-pill opacity-60 motion-reduce:hidden", DOT_TONE[tone])} />}
      <span className={cn("relative inline-flex rounded-pill", box, DOT_TONE[tone])} />
    </span>
  );
}

/** "● Live" chip for cards that refresh on their own. */
export function LiveBadge({ label = "Live", className }: { label?: string; className?: string }) {
  return (
    <StatusChip tone="success" className={cn("gap-1.5", className)}>
      <LiveDot size="xs" />
      {label}
    </StatusChip>
  );
}

/** Where a person is right now: "● In Class", "● Free", "● On Leave", "● Late". */
export function PresenceStatus({ presence, label, className }: { presence: PresenceKind; label?: string; className?: string }) {
  const meta = PRESENCE[presence];
  return (
    <StatusChip tone={meta.tone} dot className={className}>
      {label ?? meta.label}
    </StatusChip>
  );
}
