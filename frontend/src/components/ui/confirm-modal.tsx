import { useEffect, useId, useState, type ReactNode } from "react";
import { AlertTriangle, type LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { IconTile } from "@/components/ui/IconTile";
import { cn } from "@/lib/utils";

/**
 * Confirmation dialog (Radix: focus trap, Esc to close, focus returns to the
 * trigger). `variant="danger"` for destructive actions. `children` can hold
 * extra inputs (e.g. a reason field). `confirmText` asks the user to type a
 * phrase (e.g. "SEND") before the confirm button works: strong confirmation
 * for emergency or irreversible actions. `confirmDisabled` blocks it too.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  icon,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "default",
  loading = false,
  onConfirm,
  children,
  confirmText,
  confirmDisabled = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  icon?: LucideIcon;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "default" | "danger";
  loading?: boolean;
  onConfirm: () => void;
  children?: ReactNode;
  confirmText?: string;
  confirmDisabled?: boolean;
}) {
  const danger = variant === "danger";
  const typedId = useId();
  const [typed, setTyped] = useState("");
  useEffect(() => {
    if (!open) setTyped("");
  }, [open]);
  const typedOk = !confirmText || typed.trim().toUpperCase() === confirmText.toUpperCase();
  const Icon = icon ?? (danger ? AlertTriangle : undefined);
  return (
    <Dialog open={open} onOpenChange={(o) => !loading && onOpenChange(o)}>
      <DialogContent className="max-w-md gap-0 rounded-card border-border bg-surface p-card shadow-pop sm:rounded-card">
        <div className="flex items-start gap-4">
          {Icon && <IconTile icon={Icon} tone={danger ? "danger" : "brand"} size="md" round />}
          <div className="min-w-0 pt-1">
            <DialogTitle className="text-lg font-semibold tracking-tight text-fg">{title}</DialogTitle>
            {description && <DialogDescription className="mt-1.5 text-sm text-fg-muted">{description}</DialogDescription>}
          </div>
        </div>
        {children && <div className="mt-4">{children}</div>}
        {confirmText && (
          <div className="mt-4 space-y-1.5">
            <label htmlFor={typedId} className="text-sm text-fg">
              Type <strong className="font-semibold tracking-wide">{confirmText}</strong> to confirm
            </label>
            <input
              id={typedId}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              className="h-10 w-full rounded-control border border-border bg-surface px-3 text-sm uppercase tracking-wide text-fg outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
            />
          </div>
        )}
        <div className={cn("mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end")}>
          <Button variant="outline" shape="pill" onClick={() => onOpenChange(false)} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button variant={danger ? "danger" : "primary"} shape="pill" loading={loading} disabled={!typedOk || confirmDisabled} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
