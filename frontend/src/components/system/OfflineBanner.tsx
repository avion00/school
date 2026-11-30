/**
 * The strip at the top of the app while there is no connection: what still
 * works, how many changes are waiting, and any that need a choice once the
 * connection is back.
 */
import { useEffect, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CloudUpload, GitCompareArrows, WifiOff } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useOnline } from "@/hooks/useOnline";
import { transition } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { offlineQueue } from "@/services/offlineQueue";

export function OfflineBanner() {
  const online = useOnline();
  useSyncExternalStore(offlineQueue.subscribe, offlineQueue.version);
  const queries = useQueryClient();
  const [reviewing, setReviewing] = useState(false);
  const pending = offlineQueue.pending();
  const conflicts = offlineQueue.mine().filter((c) => c.conflicts);
  const failed = offlineQueue.mine().filter((c) => c.error && !c.conflicts);

  useEffect(
    () =>
      offlineQueue.onSynced((count) => {
        toast.success(`${count} ${count === 1 ? "change" : "changes"} synced.`);
        void queries.invalidateQueries();
      }),
    [queries],
  );
  // Anything kept from last time is sent as the app opens; reconnecting refreshes what was shown.
  useEffect(() => {
    if (!online) return;
    void offlineQueue.sync();
    void queries.refetchQueries({ type: "active", predicate: (q) => q.state.status === "error" });
  }, [online, queries]);

  const show = !online || pending > 0 || conflicts.length > 0 || failed.length > 0;

  return (
    <>
      <AnimatePresence initial={false}>
        {show && (
          <motion.div
            role="status"
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={transition}
            className={cn("mx-4 mt-2 flex flex-wrap items-center gap-3 rounded-tile border px-4 py-2 text-sm text-fg md:mx-6 print:hidden", online ? "border-info/40 bg-info-soft" : "border-warning/40 bg-warning-soft")}
          >
            {!online ? <WifiOff aria-hidden className="h-4 w-4 text-warning" /> : conflicts.length ? <GitCompareArrows aria-hidden className="h-4 w-4 text-info" /> : <CloudUpload aria-hidden className="h-4 w-4 text-info" />}
            <span className="min-w-0 flex-1">
              {!online && "You're offline. Loaded pages are read only; attendance, marks and notice drafts are kept. "}
              {pending > 0 && (
                <strong className="font-semibold">
                  <motion.span key={pending} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="inline-block">
                    {pending}
                  </motion.span>{" "}
                  {pending === 1 ? "change" : "changes"} will sync.
                </strong>
              )}
              {online && conflicts.length > 0 && ` ${conflicts.length} ${conflicts.length === 1 ? "change was" : "changes were"} also edited by someone else.`}
              {online && failed.length > 0 && ` ${failed.length} couldn't be sent: ${failed[0].error}`}
            </span>
            {online && conflicts.length > 0 && (
              <Button size="xs" shape="pill" onClick={() => setReviewing(true)}>
                Review
              </Button>
            )}
            {online && failed.length > 0 && (
              <>
                <Button size="xs" shape="pill" onClick={() => void offlineQueue.sync()}>
                  Try again
                </Button>
                <Button size="xs" shape="pill" variant="outline" onClick={() => failed.forEach((f) => offlineQueue.discard(f.id))}>
                  Discard
                </Button>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <Dialog open={reviewing && conflicts.length > 0} onOpenChange={setReviewing}>
        <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto bg-surface">
          <DialogHeader>
            <DialogTitle>Choose which to keep</DialogTitle>
            <DialogDescription>These were changed by someone else while you were offline.</DialogDescription>
          </DialogHeader>
          <ul className="space-y-4">
            {conflicts.map((c) => (
              <li key={c.id} className="rounded-tile border border-border p-3">
                <p className="text-sm font-medium text-fg">{c.label}</p>
                <ul className="mt-2 space-y-1 text-sm">
                  {c.conflicts!.map((d) => (
                    <li key={d.subject} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3">
                      <span className="truncate text-fg">{d.subject}</span>
                      <span className="rounded-pill bg-primary-soft px-2 py-0.5 text-xs text-primary">Yours: {d.mine}</span>
                      <span className="rounded-pill bg-surface-muted px-2 py-0.5 text-xs text-fg-muted">Now: {d.theirs}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-3 flex gap-2">
                  <Button size="xs" shape="pill" onClick={() => void offlineQueue.resolve(c.id, "mine").catch((e: Error) => toast.error(e.message))}>
                    Keep mine
                  </Button>
                  <Button size="xs" shape="pill" variant="outline" onClick={() => void offlineQueue.resolve(c.id, "theirs")}>
                    Keep theirs
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  );
}
