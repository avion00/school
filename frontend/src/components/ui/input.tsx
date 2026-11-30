import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

/**
 * Shared control look for inputs, textareas and select triggers: token
 * border/surface, brand focus ring, danger border when `aria-invalid`,
 * muted fill when read-only or disabled.
 */
export const fieldControlClass = cn(
  "w-full rounded-control border border-border bg-surface text-sm text-fg shadow-sm",
  "placeholder:text-fg-muted/70 transition-[border-color,box-shadow] duration-fast ease-out",
  "focus-visible:border-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/15",
  "aria-[invalid=true]:border-danger aria-[invalid=true]:focus-visible:ring-danger/15",
  "read-only:bg-surface-muted disabled:cursor-not-allowed disabled:bg-surface-muted disabled:opacity-60",
);

const inputVariants = cva(
  "flex file:border-0 file:bg-transparent file:text-sm file:font-medium",
  {
    variants: {
      inputSize: {
        /** Legacy size used across older pages. */
        default: "h-10 px-3 py-2",
        /** Form size from the student designs. */
        lg: "h-11 px-3.5",
      },
    },
    defaultVariants: { inputSize: "default" },
  },
);

export type InputProps = React.InputHTMLAttributes<HTMLInputElement> & VariantProps<typeof inputVariants>;

const Input = React.forwardRef<HTMLInputElement, InputProps>(({ className, type, inputSize, ...props }, ref) => (
  <input type={type} ref={ref} className={cn(fieldControlClass, inputVariants({ inputSize }), className)} {...props} />
));
Input.displayName = "Input";

export { Input };
