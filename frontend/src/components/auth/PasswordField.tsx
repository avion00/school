import { forwardRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";

import { IconButton } from "@/components/ui/icon-button";
import { Input, type InputProps } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** A password input with show / hide. `label` names the toggle for screen readers. */
export const PasswordField = forwardRef<HTMLInputElement, InputProps & { label: string }>(({ label, className, ...props }, ref) => {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input {...props} ref={ref} type={show ? "text" : "password"} className={cn("pr-11", className)} />
      <IconButton icon={show ? EyeOff : Eye} label={`${show ? "Hide" : "Show"} ${label.toLowerCase()}`} size="xs" type="button" className="absolute right-2 top-1/2 -translate-y-1/2" onClick={() => setShow((s) => !s)} aria-pressed={show} />
    </div>
  );
});
PasswordField.displayName = "PasswordField";
