import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";

import { cn } from "@/lib/utils";

const Dialog = DialogPrimitive.Root;
const DialogTrigger = DialogPrimitive.Trigger;
const DialogPortal = DialogPrimitive.Portal;
const DialogClose = DialogPrimitive.Close;

const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      "fixed inset-0 z-50 bg-black/45 backdrop-blur-[3px] data-[state=open]:animate-overlay-in data-[state=closed]:animate-overlay-out",
      className,
    )}
    {...props}
  />
));
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>
>(({ className, children, style, onOpenAutoFocus, onCloseAutoFocus, ...props }, ref) => {
  // Radix returns focus to a <DialogTrigger>; dialogs opened from code have none, so
  // remember what had focus as this one opens and go back there on close.
  const opener = React.useRef<HTMLElement | null>(null);
  // The padding as variables, so a <DialogFooter> can run edge to edge (dialogs that
  // set their own padding keep theirs).
  const pad = /(^|\s)p-0(\s|$)/.test(className ?? "") ? "0px" : /(^|\s)p-card(\s|$)/.test(className ?? "") ? "var(--space-card)" : "1.5rem";
  return (
  <DialogPortal>
    <DialogOverlay />
    <DialogPrimitive.Content
      ref={ref}
      onOpenAutoFocus={(event) => {
        opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        onOpenAutoFocus?.(event);
      }}
      onCloseAutoFocus={(event) => {
        onCloseAutoFocus?.(event);
        const el = opener.current;
        if (event.defaultPrevented || !el || el === document.body || !el.isConnected) return;
        event.preventDefault();
        el.focus();
      }}
      style={{ ["--dlg-pad" as string]: pad, ...style }}
      className={cn(
        // Centred with margins, not a transform, so the open / close motion can use transform freely.
        "fixed inset-0 z-50 m-auto grid h-fit max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg gap-5 overflow-y-auto overscroll-contain",
        "rounded-card border border-border/60 bg-surface p-[var(--dlg-pad)] text-fg shadow-pop outline-none",
        "data-[state=open]:animate-dialog-in data-[state=closed]:animate-dialog-out motion-reduce:!animate-none",
        className,
      )}
      {...props}
    >
      {children}
      <DialogPrimitive.Close
        className={cn(
          "absolute right-3.5 top-3.5 z-20 grid h-9 w-9 place-items-center rounded-pill text-fg-muted transition-colors duration-fast",
          "hover:bg-surface-muted hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 disabled:pointer-events-none",
        )}
      >
        <X className="h-[18px] w-[18px]" aria-hidden />
        <span className="sr-only">Close</span>
      </DialogPrimitive.Close>
    </DialogPrimitive.Content>
  </DialogPortal>
);
});

DialogContent.displayName = DialogPrimitive.Content.displayName;

function DialogHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("flex flex-col gap-1.5 pr-10 text-left", className)}
      {...props}
    />
  );
}

function DialogFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        // Stays in view at the bottom while a long dialog scrolls.
        "sticky bottom-[calc(var(--dlg-pad)*-1)] z-10 -mx-[var(--dlg-pad)] -mb-[var(--dlg-pad)] flex flex-col-reverse gap-2 border-t border-border/60 bg-surface/95 px-[var(--dlg-pad)] py-4 backdrop-blur sm:flex-row sm:items-center sm:justify-end",
        "rounded-b-card",
        className,
      )}
      {...props}
    />
  );
}

const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn("text-xl font-semibold leading-tight tracking-tight text-fg", className)}
    {...props}
  />
));
DialogTitle.displayName = DialogPrimitive.Title.displayName;

const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn("text-sm leading-relaxed text-fg-muted", className)}
    {...props}
  />
));
DialogDescription.displayName = DialogPrimitive.Description.displayName;

export {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogTrigger,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
};
