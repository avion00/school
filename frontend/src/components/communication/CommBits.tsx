import type { ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Pencil, Sparkles, X } from "lucide-react";

import { CHANNEL, MESSAGE_STATUS, fmtCount } from "@/components/communication/meta";
import { Button } from "@/components/ui/button";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { StatusChip } from "@/components/ui/StatusChip";
import { growX, suggestionIn } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { Channel, FunnelStep, MessageStatus } from "@/types/communication";

/** "📱 App" chip in the channel's colour. */
export function ChannelChip({ channel, size = "sm", className }: { channel: Channel; size?: "sm" | "md"; className?: string }) {
  const c = CHANNEL[channel];
  const Icon = c.icon;
  return (
    <StatusChip tone={c.tone} size={size} className={className}>
      <Icon className="h-3 w-3" aria-hidden />
      {c.label === "Voice call" ? "Voice" : c.label}
    </StatusChip>
  );
}

/** Compact channel icons (tables); each icon is named for screen readers. */
export function ChannelIcons({ channels, className }: { channels: Channel[]; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      {channels.map((ch) => {
        const c = CHANNEL[ch];
        const Icon = c.icon;
        return (
          <span key={ch} title={c.label} className={cn("grid h-6 w-6 place-items-center rounded-tile", c.soft, c.text)}>
            <Icon className="h-3.5 w-3.5" aria-hidden />
            <span className="sr-only">{c.label}</span>
          </span>
        );
      })}
    </span>
  );
}

/** Message status with words (never colour alone); "Sending" shows a moving bar and its percentage. */
export function MessageStatusChip({ status, progress = 0 }: { status: MessageStatus; progress?: number }) {
  if (status === "sending") {
    const pct = Math.round(progress * 100);
    return (
      <span className="flex min-w-[7rem] items-center gap-2" role="status" aria-label={`Sending, ${pct}%`}>
        <ProgressBar value={pct} label={`Sending ${pct}%`} striped size="xs" className="flex-1" />
        <span className="text-xs font-semibold tabular text-fg">{pct}%</span>
      </span>
    );
  }
  const s = MESSAGE_STATUS[status];
  return (
    <StatusChip tone={s.tone} dot>
      {s.label}
    </StatusChip>
  );
}

const FUNNEL_FILL = ["bg-chart-1 text-primary-foreground", "bg-chart-3 text-primary-foreground", "bg-chart-4 text-fg", "bg-primary-soft text-fg"];

/**
 * Delivery funnel: one bar per step, each narrower than the last, growing
 * left to right. Percentages are of the first step (sent).
 */
export function DeliveryFunnel({ steps, hint, className }: { steps: FunnelStep[]; hint?: Partial<Record<FunnelStep["key"], ReactNode>>; className?: string }) {
  const first = steps[0]?.value || 1;
  return (
    <ol className={cn("space-y-2.5", className)} aria-label="Delivery funnel">
      {steps.map((s, i) => {
        const pct = Math.round((s.value / first) * 1000) / 10;
        const inset = i * 4;
        return (
          <li key={s.key} className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-3">
            <span className="text-sm text-fg">{s.label}</span>
            <div className="relative h-10" style={{ marginLeft: `${inset}%`, marginRight: `${inset * 1.5}%` }}>
              <motion.div
                variants={growX}
                initial="hidden"
                animate="show"
                custom={i}
                style={{ originX: 0 }}
                className={cn("flex h-full items-center justify-center gap-2 rounded-control px-3 text-sm font-semibold tabular", FUNNEL_FILL[i] ?? FUNNEL_FILL[3])}
              >
                <span className="text-base">{fmtCount(s.value)}</span>
                {i > 0 && <span className="text-xs font-medium opacity-90">{pct}%</span>}
                {hint?.[s.key] && <span className="truncate text-2xs font-normal opacity-80">{hint[s.key]}</span>}
              </motion.div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * An AI suggestion the admin reviews: slides in, "Use this" applies it (the
 * caller cross-fades it into the editor). Nothing is sent from here.
 */
export function AiSuggestionBox({
  open,
  loading,
  text,
  onUse,
  onEdit,
  onDismiss,
  useLabel = "Use this",
  className,
}: {
  open: boolean;
  loading?: boolean;
  text: string;
  onUse: () => void;
  onEdit?: () => void;
  onDismiss: () => void;
  useLabel?: string;
  className?: string;
}) {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          variants={suggestionIn}
          initial="hidden"
          animate="show"
          exit="exit"
          role="region"
          aria-label="AI suggestion"
          aria-live="polite"
          className={cn("relative flex flex-wrap items-start gap-3 rounded-tile border border-ai/20 bg-ai-light p-3", className)}
        >
          <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-ai" aria-hidden />
          <div className="min-w-0 flex-1 basis-48">
            {loading ? (
              <div className="space-y-2" aria-busy>
                <span className="sr-only">Thinking…</span>
                <div className="h-3 w-4/5 animate-pulse rounded-pill bg-ai/15" />
                <div className="h-3 w-3/5 animate-pulse rounded-pill bg-ai/15" />
              </div>
            ) : (
              <p className="whitespace-pre-line text-sm text-fg">{text}</p>
            )}
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            {onEdit && !loading && (
              <Button permission="communication.edit" variant="ai-outline" size="sm" shape="pill" onClick={onEdit}>
                <Pencil aria-hidden />
                Edit
              </Button>
            )}
            <Button variant="ai" size="sm" shape="pill" onClick={onUse} disabled={loading}>
              {useLabel}
            </Button>
            <button type="button" onClick={onDismiss} aria-label="Dismiss suggestion" className="grid h-7 w-7 place-items-center rounded-pill text-fg-muted hover:bg-surface hover:text-fg">
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Small "label · value" row used in side panels. */
export function KeyValue({ label, children, className }: { label: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-center justify-between gap-3 py-1.5 text-sm", className)}>
      <span className="text-fg-muted">{label}</span>
      <span className="font-medium text-fg">{children}</span>
    </div>
  );
}
