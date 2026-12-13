import { useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Clock, Sparkles, type LucideIcon } from "lucide-react";

import { AiBadge, AIThinking, AiUnavailable } from "@/components/ai/AiBits";
import { AISuggestionRow } from "@/components/ai/AISuggestionRow";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { timeAgo } from "@/lib/format";
import { DURATION, EASE_OUT, successCollapse } from "@/lib/motion";
import { useAIEnabled, useAIGloballyOn } from "@/hooks/useAI";
import type { AiFeatureId } from "@/lib/settings/platform/ops";
import { cn } from "@/lib/utils";

export interface AIInsightItem {
  id: string;
  icon?: LucideIcon;
  text: string;
  leading?: ReactNode;
  actionLabel?: string;
  onAction?: () => Promise<unknown> | void;
  doneLabel?: string;
}

export interface AIInsightCardProps {
  title: string;
  items: AIInsightItem[];
  loading?: boolean;
  error?: { onRetry: () => void };
  /** Shown when there are no suggestions. */
  emptyText?: string;
  /** Right side of the header; defaults to the "Powered by AI" chip. */
  headerAction?: ReactNode;
  /** When the insights were generated (footer "Generated automatically · 2 min ago"). */
  generatedAt?: string | null;
  /** Remove a suggestion from the list after it was applied. */
  dismissOnDone?: boolean;
  /** Extra content under the list (links…). */
  children?: ReactNode;
  /** Picture left of the suggestions (single-recommendation cards, e.g. a lightbulb). */
  illustration?: ReactNode;
  /** row: each suggestion on its own white band (default) · plain: a bare list. */
  rowAppearance?: "row" | "plain";
  className?: string;
  bodyClassName?: string;
  /** The AI feature this card belongs to (Platform Settings → AI); off = hidden. */
  feature?: AiFeatureId;
}

/**
 * AI insights card (every module): violet AI surface, ✨ title, suggestions
 * that appear one by one, each with an action that turns into a ✓, a
 * "Thinking…" shimmer while loading and a "Generated automatically" footer.
 */
export function AIInsightCard({
  title,
  items,
  loading,
  error,
  emptyText = "Nothing needs your attention right now.",
  headerAction,
  generatedAt,
  dismissOnDone,
  children,
  illustration,
  rowAppearance = "row",
  className,
  bodyClassName,
  feature = "insights",
}: AIInsightCardProps) {
  const [dismissed, setDismissed] = useState<string[]>([]);
  const on = useAIEnabled(feature);
  const globalOn = useAIGloballyOn();
  const visible = items.filter((i) => !dismissed.includes(i.id));

  if (!on) {
    // Switched off for the whole platform: say so. Off for this plan or school: just not there.
    if (globalOn) return null;
    return (
      <Card variant="ai" className={cn("overflow-hidden", className)}>
        <div className="p-card">
          <AiUnavailable />
        </div>
      </Card>
    );
  }

  return (
    <Card variant="ai" className={cn("h-full overflow-hidden", className)}>
      <div className={cn("flex h-full flex-col gap-4 p-card", bodyClassName)}>
        <div className="flex items-center gap-3">
          <Sparkles className="h-6 w-6 shrink-0 text-ai" aria-hidden />
          <h3 className="min-w-0 flex-1 truncate text-title font-semibold tracking-tight text-fg">
            {title}
          </h3>
          {headerAction ?? <AiBadge />}
        </div>

        <div
          className={cn("flex-1", illustration && "flex items-center gap-4")}
        >
          {illustration && (
            <div aria-hidden className="hidden shrink-0 sm:block">
              {illustration}
            </div>
          )}
          <div aria-live="polite" className="min-w-0 flex-1">
            {loading ? (
              <AIThinking rows={Math.max(2, Math.min(3, items.length || 3))} />
            ) : error ? (
              <ErrorState
                compact
                title="AI suggestions unavailable"
                onRetry={error.onRetry}
              />
            ) : visible.length === 0 ? (
              <EmptyState compact title={emptyText} icon={Sparkles} />
            ) : (
              <ul className="space-y-2">
                <AnimatePresence initial={true}>
                  {visible.map((item, i) => (
                    <motion.li
                      key={item.id}
                      layout
                      variants={successCollapse}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{
                        opacity: 1,
                        y: 0,
                        transition: {
                          duration: DURATION.slow,
                          ease: EASE_OUT,
                          delay: i * 0.12,
                        },
                      }}
                      exit="exit"
                    >
                      <AISuggestionRow
                        appearance={rowAppearance}
                        icon={item.icon}
                        text={item.text}
                        leading={item.leading}
                        actionLabel={item.actionLabel}
                        onAction={item.onAction}
                        doneLabel={item.doneLabel}
                        onDone={
                          dismissOnDone
                            ? () => setDismissed((d) => [...d, item.id])
                            : undefined
                        }
                      />
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            )}
          </div>
        </div>

        {children}

        {generatedAt !== undefined && !loading && !error && (
          <p className="flex items-center gap-2 text-xs text-fg-muted">
            <Clock className="h-3.5 w-3.5 text-ai" aria-hidden />
            <span>
              <span className="font-medium text-fg">
                Generated automatically
              </span>
              {generatedAt && ` · ${timeAgo(generatedAt)}`}
            </span>
          </p>
        )}
      </div>
    </Card>
  );
}
