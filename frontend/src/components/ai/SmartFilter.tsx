import { useRef, useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import { Loader2, Sparkles, X } from "lucide-react";

import { fastTransition } from "@/lib/motion";
import { useAIEnabled } from "@/hooks/useAI";
import type { AiFeatureId } from "@/lib/settings/platform/ops";
import { cn } from "@/lib/utils";

/**
 * "✨ Smart filter" chip: click to type a plain-language filter
 * ("free teachers in period 3"); the AI service turns it into list filters.
 * Shows the applied summary afterwards, with ✕ to clear it.
 */
export function SmartFilter({
  example,
  applied,
  onSubmit,
  onClear,
  className,
  feature = "smart-search",
}: {
  /** Shown in the collapsed chip as a hint. */
  example: string;
  /** Summary of the filter that is currently applied (from the last submit). */
  applied?: string;
  /** Resolves with the summary, or "" when nothing was understood. */
  onSubmit: (text: string) => Promise<string>;
  onClear?: () => void;
  className?: string;
  /** The AI feature (Platform Settings → AI); off = hidden. */
  feature?: AiFeatureId;
}) {
  const on = useAIEnabled(feature);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [miss, setMiss] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    setMiss(false);
    try {
      const summary = await onSubmit(text.trim());
      if (summary) {
        setOpen(false);
        setText("");
      } else setMiss(true);
    } finally {
      setBusy(false);
    }
  };

  if (!on) return null;

  const chip = "inline-flex h-10 items-center gap-2 rounded-pill border border-ai/30 bg-ai-light px-4 text-sm font-medium text-ai";

  return (
    <div className={cn("relative", className)}>
        {open ? (
          <motion.form
            onSubmit={(e) => void submit(e)}
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={fastTransition}
            className={cn(chip, "w-full max-w-sm bg-surface pr-2 focus-within:ring-4 focus-within:ring-ai/15")}
          >
            {busy ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden /> : <Sparkles className="h-4 w-4 shrink-0" aria-hidden />}
            <label htmlFor="smart-filter" className="sr-only">
              Describe the teachers you want to see
            </label>
            <input
              id="smart-filter"
              ref={inputRef}
              autoFocus
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setMiss(false);
              }}
              onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
              placeholder={example}
              aria-invalid={miss || undefined}
              aria-describedby={miss ? "smart-filter-miss" : undefined}
              className="min-w-0 flex-1 bg-transparent text-fg outline-none placeholder:text-fg-muted/70"
            />
            <button type="button" onClick={() => setOpen(false)} aria-label="Close smart filter" className="rounded-pill p-1 hover:bg-ai-light">
              <X className="h-4 w-4" aria-hidden />
            </button>
          </motion.form>
        ) : applied ? (
          <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={fastTransition} className={chip}>
            <Sparkles className="h-4 w-4 shrink-0" aria-hidden />
            <button type="button" onClick={() => setOpen(true)} className="max-w-[16rem] truncate hover:underline">
              {applied}
            </button>
            {onClear && (
              <button type="button" onClick={onClear} aria-label="Clear smart filter" className="-mr-2 rounded-pill p-1 hover:bg-surface/60">
                <X className="h-4 w-4" aria-hidden />
              </button>
            )}
          </motion.span>
        ) : (
          <motion.button
            type="button"
            onClick={() => setOpen(true)}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
           
            transition={fastTransition}
            className={cn(chip, "transition-colors duration-fast hover:border-ai/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ai/50")}
          >
            <Sparkles className="h-4 w-4 shrink-0" aria-hidden />
            <span className="truncate">
              Smart filter: <span className="font-normal">‘{example}’</span>
            </span>
          </motion.button>
        )}
      {miss && (
        <p id="smart-filter-miss" role="status" className="absolute right-0 top-full mt-1 whitespace-nowrap text-right text-xs text-fg-muted">
          Try “overloaded science teachers” or “free in period 3”.
        </p>
      )}
    </div>
  );
}
