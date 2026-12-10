import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Round icon-only button. `label` is required: it becomes the aria-label.
 *  - ghost: no chrome until hover        - surface: white circle (topbar)
 *  - outline: hairline circle (card ↗)   - solid: brand fill
 *  - glass: translucent white on dark/brand cards
 */
const iconButtonVariants = cva(
  [
    "relative inline-flex shrink-0 items-center justify-center rounded-pill",
    "transition-[color,background-color,border-color,box-shadow,transform] duration-fast ease-out active:scale-[0.94]",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-surface",
    "disabled:pointer-events-none disabled:opacity-40",
  ],
  {
    variants: {
      variant: {
        ghost: "text-fg-muted hover:bg-surface-muted hover:text-fg",
        surface: "bg-surface text-fg shadow-card hover:shadow-card-hover hover:text-primary",
        outline: "border border-border bg-surface text-fg hover:border-primary/40 hover:bg-primary-soft hover:text-primary",
        soft: "bg-surface-muted text-fg hover:bg-primary-soft hover:text-primary",
        solid: "bg-primary text-primary-foreground hover:bg-primary-dark",
        glass: "bg-surface/95 text-primary hover:bg-surface",
      },
      size: {
        xs: "h-7 w-7 [&_svg]:size-3.5",
        sm: "h-8 w-8 [&_svg]:size-4",
        md: "h-10 w-10 [&_svg]:size-[1.125rem]",
        lg: "h-12 w-12 [&_svg]:size-5",
      },
    },
    defaultVariants: { variant: "ghost", size: "md" },
  },
);

export interface IconButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children">,
    VariantProps<typeof iconButtonVariants> {
  icon: LucideIcon;
  label: string;
  /** Small count bubble in the top-right corner (e.g. unread notifications). */
  badge?: number;
}

export { iconButtonVariants };

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { icon: Icon, label, variant, size, badge, className, type = "button", ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={badge ? `${label} (${badge})` : label}
      className={cn(iconButtonVariants({ variant, size }), className)}
      {...props}
    >
      <Icon aria-hidden />
      {badge ? (
        <span className="absolute -right-0.5 -top-0.5 flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-pill bg-primary px-1 text-2xs font-semibold leading-none text-primary-foreground ring-2 ring-surface">
          {badge > 99 ? "99+" : badge}
        </span>
      ) : null}
    </button>
  );
});
