import * as React from "react";

import { fieldControlClass } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** Multi-line text input with the shared field look; vertically resizable. */
export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, rows = 3, ...props }, ref) => (
    <textarea ref={ref} rows={rows} className={cn(fieldControlClass, "min-h-[5rem] resize-y px-3.5 py-2.5", className)} {...props} />
  ),
);
Textarea.displayName = "Textarea";
