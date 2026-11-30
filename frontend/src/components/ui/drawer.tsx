import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Right-side sliding drawer shell — the canonical way to build a detail/edit
 * panel (ticket details, record inspector, filter panel) instead of a
 * one-off DialogPrimitive assembly per page.
 */
export function Drawer({
  open,
  onOpenChange,
  title,
  description,
  headerAction,
  footer,
  children,
  widthClassName = "max-w-xl",
  side = "right",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Required for screen readers (Radix Dialog title). */
  title: ReactNode;
  description?: ReactNode;
  /** Extra controls left of the close button. */
  headerAction?: ReactNode;
  /** Pinned under the scrolling body (composer, actions). */
  footer?: ReactNode;
  children: ReactNode;
  widthClassName?: string;
  /** bottom: a sheet that slides up (phone filters). */
  side?: "right" | "bottom";
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          className={cn(
            "fixed z-50 flex w-full flex-col border-border bg-surface text-fg shadow-pop focus:outline-none",
            "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:duration-300 data-[state=closed]:duration-200",
            side === "bottom"
              ? "inset-x-0 bottom-0 max-h-[85vh] rounded-t-shell border-t data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom"
              : ["inset-y-0 right-0 border-l data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right", widthClassName],
          )}
          {...(description ? {} : { "aria-describedby": undefined })}
        >
          <div className="flex shrink-0 items-center gap-3 border-b border-border px-5 py-4">
            <div className="min-w-0 flex-1">
              <DialogPrimitive.Title className="text-title font-semibold text-fg">{title}</DialogPrimitive.Title>
              {description && <DialogPrimitive.Description className="text-xs text-fg-muted">{description}</DialogPrimitive.Description>}
            </div>
            {headerAction}
            <DialogPrimitive.Close
              aria-label="Close"
              className="rounded-pill p-1.5 text-fg-muted transition-colors duration-fast hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
            >
              <X className="h-4 w-4" aria-hidden />
            </DialogPrimitive.Close>
          </div>
          <div className="flex-1 overflow-y-auto">{children}</div>
          {footer && <div className="shrink-0 border-t border-border p-4">{footer}</div>}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
