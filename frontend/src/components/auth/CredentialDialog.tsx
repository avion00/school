import { KeyRound } from "lucide-react";

import { CredentialPanel } from "@/components/auth/CredentialPanel";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { IssuedCredential, LinkedAccount } from "@/lib/auth/slips";
import { cn } from "@/lib/utils";
import type { AdminTarget } from "@/services/authService";
import type { SchoolDocumentProfile } from "@/types/reports";

/**
 * The one-time view as a dialog. A stray click or Escape doesn't close it: the
 * passwords can't be shown again, so closing is deliberate.
 */
export function CredentialDialog({
  credentials,
  linked = [],
  profile,
  target,
  onClose,
}: {
  credentials: IssuedCredential[];
  /** Parents who already had a login and just gained a child. */
  linked?: LinkedAccount[];
  profile: SchoolDocumentProfile;
  target?: AdminTarget;
  onClose: () => void;
}) {
  const single = credentials.length === 1 && !linked.length;
  const open = credentials.length > 0 || linked.length > 0;
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        className={cn(
          "flex max-h-[92vh] flex-col gap-0 overflow-hidden rounded-card border-border bg-surface p-0 shadow-pop sm:rounded-card",
          "data-[state=open]:slide-in-from-bottom-3 data-[state=open]:duration-300 data-[state=closed]:duration-200",
          single ? "max-w-lg" : "max-w-2xl",
        )}
        onInteractOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        <div className="flex items-start gap-3.5 px-6 pb-4 pt-6">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill bg-primary-soft text-primary">
            <KeyRound className="h-5 w-5" aria-hidden />
          </span>
          <div className="min-w-0 pr-6">
            <DialogTitle className="text-title font-semibold tracking-tight text-fg">{single ? "Login details" : credentials.length ? "Accounts are ready" : "Parents linked"}</DialogTitle>
            <DialogDescription className="mt-1 text-sm text-fg-muted">
              {single
                ? "Give these to their owner in person."
                : credentials.length
                  ? "Print the slips and hand them out, or send the sign-in details by SMS."
                  : "These parents already had a login; the new children were added to their accounts."}
            </DialogDescription>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-5">
          <CredentialPanel credentials={credentials} linked={linked} profile={profile} target={target} />
        </div>
        <div className="flex justify-end border-t border-border bg-surface-muted/50 px-6 py-4">
          <Button shape="pill" size="lg" variant={single ? "default" : "outline"} onClick={onClose} className="min-w-28">
            Done
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
