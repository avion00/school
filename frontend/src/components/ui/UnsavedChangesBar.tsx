import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { PatternBackground } from "@/components/ui/PatternBackground";
import { slideUp } from "@/lib/motion";
import { cn } from "@/lib/utils";

/**
 * Sticky bar that slides up while a form has unsaved changes:
 * "✓ You have unsaved changes | Discard | Save Changes".
 */
export function UnsavedChangesBar({
  visible,
  onDiscard,
  onSave,
  saving,
  message = "You have unsaved changes",
  saveLabel = "Save Changes",
  className,
}: {
  visible: boolean;
  onDiscard: () => void;
  onSave: () => void;
  saving?: boolean;
  message?: string;
  saveLabel?: string;
  className?: string;
}) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          variants={slideUp}
          initial="hidden"
          animate="show"
          exit="exit"
          role="region"
          aria-label="Unsaved changes"
          className={cn(
            "sticky bottom-4 z-30 overflow-hidden rounded-card border border-primary/20 bg-primary-soft shadow-pop print:hidden",
            className,
          )}
        >
          <PatternBackground variant="waves" className="-z-10 text-primary-mid" />
          <div className="relative flex flex-wrap items-center gap-3 px-card py-3 sm:gap-5">
            <CheckCircle2 className="h-6 w-6 shrink-0 text-success" aria-hidden />
            <p className="text-sm font-medium text-fg" aria-live="polite">
              {message}
            </p>
            <span aria-hidden className="hidden h-6 w-px bg-border sm:block" />
            <Button variant="ghost" shape="pill" onClick={onDiscard} disabled={saving}>
              Discard
            </Button>
            <Button shape="pill" size="lg" onClick={onSave} loading={saving} className="ml-auto sm:ml-0">
              {saveLabel}
            </Button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
