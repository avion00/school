import { Fragment, type ReactNode } from "react";
import { Sparkles } from "lucide-react";

import { ShimmerText } from "@/components/motion/ShimmerText";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { cn } from "@/lib/utils";

/**
 * Renders AI text where names are wrapped in **double asterisks** as
 * emphasised spans (the AI service returns plain strings).
 */
export function AiText({ text, className }: { text: string; className?: string }) {
  const parts = text.split(/\*\*(.+?)\*\*/g);
  return (
    <span className={className}>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <strong key={i} className="font-semibold text-fg">
            {part}
          </strong>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </span>
  );
}

/** "✨ Powered by AI" chip for AI card headers. */
export function AiBadge({ children = "Powered by AI", className }: { children?: ReactNode; className?: string }) {
  return (
    <StatusChip tone="ai" appearance="outline" className={cn("gap-1.5", className)}>
      <Sparkles className="h-3.5 w-3.5" aria-hidden />
      {children}
    </StatusChip>
  );
}

/** Shown in place of an AI card while the platform has AI switched off. */
export function AiUnavailable({ className }: { className?: string }) {
  return (
    <p role="status" className={cn("flex items-center gap-2 text-sm text-fg-muted", className)}>
      <Sparkles className="h-4 w-4 shrink-0 text-ai/60" aria-hidden />
      AI features are temporarily unavailable.
    </p>
  );
}

/** Small "✨ auto-filled" tag next to a form label (fields filled by AI / automation). */
export function AutoFilledTag({ label = "auto-filled", className }: { label?: string; className?: string }) {
  return (
    <StatusChip tone="ai" appearance="outline" className={cn("h-5 gap-1 px-2 text-2xs", className)}>
      <Sparkles className="h-3 w-3" aria-hidden />
      {label}
    </StatusChip>
  );
}

/** Loading state for AI content: shimmering rows and a "Thinking…" label. */
export function AIThinking({ rows = 3, label = "Thinking…", className }: { rows?: number; label?: string; className?: string }) {
  return (
    <div className={cn("space-y-2.5", className)} role="status" aria-live="polite">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 rounded-tile bg-surface/70 px-3 py-3">
          <Skeleton className="h-5 w-5 shrink-0 rounded-pill bg-ai-light" />
          <Skeleton className={cn("h-4 bg-ai-light", i % 2 ? "w-2/3" : "w-4/5")} />
        </div>
      ))}
      <p className="flex items-center gap-2 px-1 text-xs">
        <Sparkles className="h-3.5 w-3.5 text-ai" aria-hidden />
        <ShimmerText>{label}</ShimmerText>
      </p>
    </div>
  );
}
