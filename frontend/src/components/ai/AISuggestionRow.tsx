import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Check, type LucideIcon } from "lucide-react";

import { AiText } from "@/components/ai/AiBits";
import { Button } from "@/components/ui/button";
import { fastTransition, popIn } from "@/lib/motion";
import { useAIEnabled } from "@/hooks/useAI";
import type { AiFeatureId } from "@/lib/settings/platform/ops";
import { cn } from "@/lib/utils";

export type SuggestionState = "idle" | "loading" | "done";

export interface AISuggestionRowProps {
  icon?: LucideIcon;
  /** AI text; **name** renders emphasised. */
  text: string;
  /** Avatar or other visual before the text (replaces the icon). */
  leading?: ReactNode;
  actionLabel?: string;
  /** Runs the suggestion. A returned promise shows a spinner, then a ✓. Throw to stay idle. */
  onAction?: () => Promise<unknown> | void;
  /** Label of the success state. */
  doneLabel?: string;
  /** Called after the success state has shown (e.g. to remove the row). */
  onDone?: () => void;
  /** row: white band inside an AI card · plain: no band (lists inside cards). */
  appearance?: "row" | "plain";
  className?: string;
  /** The AI feature (Platform Settings → AI); off = hidden. */
  feature?: AiFeatureId;
}

/**
 * One AI suggestion: icon, text and an action that goes idle → loading → ✓.
 * Keyboard and screen-reader friendly (the button announces its state).
 */
export function AISuggestionRow({
  icon: Icon,
  text,
  leading,
  actionLabel,
  onAction,
  doneLabel = "Done",
  onDone,
  appearance = "row",
  className,
  feature = "insights",
}: AISuggestionRowProps) {
  const [state, setState] = useState<SuggestionState>("idle");
  const doneTimer = useRef<number>();
  useEffect(() => () => window.clearTimeout(doneTimer.current), []);
  const on = useAIEnabled(feature);

  const run = async () => {
    if (!onAction || state !== "idle") return;
    setState("loading");
    try {
      await onAction();
      setState("done");
      if (onDone) doneTimer.current = window.setTimeout(onDone, 900);
    } catch {
      setState("idle");
    }
  };

  if (!on) return null;

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-2",
        appearance === "row" && "rounded-tile bg-surface/80 px-3 py-2.5",
        className,
      )}
    >
      {leading ?? (Icon && <Icon className="h-5 w-5 shrink-0 text-ai" aria-hidden />)}
      <AiText text={text} className="min-w-[12rem] flex-1 text-sm text-fg" />
      {actionLabel && onAction && (
        <div className="ml-auto shrink-0">
          <AnimatePresence mode="wait" initial={false}>
            {state === "done" ? (
              <motion.span
                key="done"
                variants={popIn}
                initial="hidden"
                animate="show"
                exit="exit"
                role="status"
                className="inline-flex h-7 items-center gap-1.5 rounded-pill bg-success-soft px-3 text-xs font-medium text-success"
              >
                <Check className="h-3.5 w-3.5" aria-hidden />
                {doneLabel}
              </motion.span>
            ) : (
              <motion.span key="action" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={fastTransition}>
                <Button variant="ai-outline" size="xs" shape="pill" loading={state === "loading"} onClick={() => void run()}>
                  {actionLabel}
                  {state === "idle" && <ArrowRight aria-hidden />}
                </Button>
              </motion.span>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
