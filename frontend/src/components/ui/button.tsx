import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Check, Loader2 } from "lucide-react";

import { useMay } from "@/components/access/useAccess";
import type { Permission } from "@/lib/access/permissions";
import { cn } from "@/lib/utils";

/**
 * Button. Variants (all theme-token driven):
 *  - default / primary: solid brand fill          - outline: neutral border
 *  - outline-primary: brand border + brand text   - soft: brand tint fill
 *  - ghost, secondary, link, destructive / danger
 * `shape="pill"` gives the fully rounded buttons used across the dashboard.
 */
const buttonVariants = cva(
  [
    "inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium select-none",
    "transition-[color,background-color,border-color,box-shadow,transform] duration-fast ease-out",
    "active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-surface",
    "disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  ],
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground shadow-sm hover:bg-primary-dark hover:shadow-md hover:-translate-y-px active:translate-y-0",
        primary: "bg-primary text-primary-foreground shadow-sm hover:bg-primary-dark hover:shadow-md hover:-translate-y-px active:translate-y-0",
        destructive: "bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90 hover:-translate-y-px active:translate-y-0",
        danger: "bg-danger text-destructive-foreground shadow-sm hover:bg-danger/90 hover:-translate-y-px active:translate-y-0",
        outline: "border border-border bg-surface text-fg shadow-sm hover:bg-surface-muted hover:-translate-y-px active:translate-y-0",
        "outline-primary": "border border-primary/70 bg-surface text-primary hover:bg-primary-soft hover:-translate-y-px active:translate-y-0",
        soft: "bg-primary-soft text-primary-dark hover:bg-primary-glow dark:text-fg hover:-translate-y-px active:translate-y-0",
        secondary: "bg-secondary text-secondary-foreground shadow-sm hover:bg-secondary/80 hover:-translate-y-px active:translate-y-0",
        ghost: "text-fg hover:bg-surface-muted",
        /** AI / automation actions ("✨ Auto-assign", "Apply to form"). */
        ai: "bg-ai-solid text-ai-foreground shadow-ai-glow hover:brightness-105 hover:-translate-y-px active:translate-y-0",
        /** Secondary AI action: outlined in the AI accent ("Assign Substitute →"). */
        "ai-outline": "border border-ai/40 bg-surface text-ai shadow-sm hover:bg-ai-light hover:-translate-y-px active:translate-y-0",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-4 py-2 text-sm",
        xs: "h-7 px-3 text-xs [&_svg]:size-3.5",
        sm: "h-8 px-3 text-xs",
        md: "h-10 px-4 text-sm",
        lg: "h-11 px-5 text-sm",
        xl: "h-12 px-6 text-base",
        icon: "h-9 w-9",
      },
      shape: {
        rounded: "rounded-xl",
        pill: "rounded-pill",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
      shape: "rounded",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  /** Shows a spinner in place of the icon slot and disables the button. */
  loading?: boolean;
  /** Briefly shows a checkmark (e.g. after a successful save) — caller controls duration. */
  success?: boolean;
  /** Not rendered for users without this permission. */
  permission?: Permission;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, shape, asChild = false, loading, success, disabled, children, permission, ...props }, ref) => {
    const allowed = useMay(permission);
    if (!allowed) return null;
    const classes = cn(buttonVariants({ variant, size, shape }), className);
    if (asChild) {
      return (
        <Slot className={classes} ref={ref} {...props}>
          {children}
        </Slot>
      );
    }
    return (
      <button className={classes} ref={ref} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
        {loading ? <Loader2 className="animate-spin" aria-hidden /> : success ? <Check aria-hidden /> : null}
        {children}
      </button>
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
