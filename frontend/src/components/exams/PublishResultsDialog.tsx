import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Send } from "lucide-react";

import { withTwoStep } from "@/components/access/twoStep";
import { SuccessCheck } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { panelSwap } from "@/lib/motion";
import { formatNumber } from "@/lib/format";

export interface PublishOutcome {
  scheduled: string | null;
  published: number;
  withheld: number;
}

/**
 * Publish (or schedule) an exam's results: confirm, a short progress state,
 * then a ✓ with what happened. It can't be closed while publishing; a failure
 * returns to the confirmation (the caller shows the error).
 */
export function PublishResultsDialog({
  open,
  onOpenChange,
  examName,
  students,
  scheduleFor,
  onPublish,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  examName: string;
  students: number;
  /** A date when scheduling instead of publishing now. */
  scheduleFor: string | null;
  onPublish: () => Promise<PublishOutcome | null | undefined>;
}) {
  const [state, setState] = useState<"confirm" | "publishing" | "done">("confirm");
  const [outcome, setOutcome] = useState<PublishOutcome | null>(null);

  useEffect(() => {
    if (!open) return;
    setState("confirm");
    setOutcome(null);
  }, [open]);

  const submit = async () => {
    setState("publishing");
    try {
      setOutcome((await onPublish()) ?? null);
      setState("done");
    } catch {
      setState("confirm");
    }
  };

  const verb = scheduleFor ? "Schedule" : "Publish";
  return (
    <Dialog open={open} onOpenChange={(o) => state !== "publishing" && onOpenChange(o)}>
      <DialogContent className="max-w-md bg-surface">
        <AnimatePresence mode="wait" initial={false}>
          {state === "done" ? (
            <motion.div key="done" variants={panelSwap} initial="hidden" animate="show" exit="exit" className="flex flex-col items-center gap-3 py-6 text-center" aria-live="polite">
              <SuccessCheck />
              <DialogTitle>{outcome?.scheduled ? "Results scheduled" : "Results published"}</DialogTitle>
              <DialogDescription>
                {outcome?.scheduled
                  ? `${examName} results go out on ${scheduleFor}.`
                  : `${formatNumber((outcome?.published ?? 0))} students can see their ${examName} results${outcome?.withheld ? ` · ${outcome.withheld} held for unpaid fees` : ""}.`}
              </DialogDescription>
              <Button shape="pill" className="mt-2" onClick={() => onOpenChange(false)}>
                Done
              </Button>
            </motion.div>
          ) : (
            <motion.div key="confirm" variants={panelSwap} initial="hidden" animate="show" exit="exit" className="grid gap-5">
              <DialogHeader>
                <DialogTitle>{scheduleFor ? `Schedule the results for ${scheduleFor}?` : `Publish ${examName} results?`}</DialogTitle>
                <DialogDescription>Published results are read-only. Students' profiles, parents' app and report cards update at once.</DialogDescription>
              </DialogHeader>
              {state === "publishing" && (
                <div className="space-y-1.5" role="status">
                  <ProgressBar value={90} striped label={`${verb} in progress`} />
                  <p className="text-xs text-fg-muted">
                    {scheduleFor ? "Scheduling…" : `Publishing results for ${formatNumber(students)} students…`}
                  </p>
                </div>
              )}
              <DialogFooter className="gap-2">
                <Button variant="outline" shape="pill" onClick={() => onOpenChange(false)} disabled={state === "publishing"}>
                  Cancel
                </Button>
                <Button shape="pill" loading={state === "publishing"} onClick={() => withTwoStep("exams.approve", () => void submit())}>
                  <Send aria-hidden />
                  {verb}
                </Button>
              </DialogFooter>
            </motion.div>
          )}
        </AnimatePresence>
      </DialogContent>
    </Dialog>
  );
}
