import { CredentialPanel } from "@/components/auth/CredentialPanel";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { IssuedCredential } from "@/lib/auth/slips";
import type { AdminTarget } from "@/services/authService";
import type { SchoolDocumentProfile } from "@/types/reports";

/**
 * The one-time view as a dialog. A stray click or Escape doesn't close it: the
 * passwords can't be shown again, so closing is deliberate.
 */
export function CredentialDialog({ credentials, profile, target, onClose }: { credentials: IssuedCredential[]; profile: SchoolDocumentProfile; target?: AdminTarget; onClose: () => void }) {
  return (
    <Dialog open={credentials.length > 0} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="max-h-[92vh] max-w-lg gap-4 overflow-y-auto rounded-card border-border bg-surface p-card shadow-pop sm:rounded-card"
        onInteractOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        <div>
          <DialogTitle className="text-lg font-semibold tracking-tight text-fg">{credentials.length === 1 ? "Login details" : "New login details"}</DialogTitle>
          <DialogDescription className="mt-1 text-sm text-fg-muted">
            {credentials.length === 1 ? "Give these to their owner in person." : "Print the slips and hand them out."}
          </DialogDescription>
        </div>
        {credentials.length > 0 && <CredentialPanel credentials={credentials} profile={profile} target={target} />}
        <Button shape="pill" size="lg" onClick={onClose}>
          Done
        </Button>
      </DialogContent>
    </Dialog>
  );
}
