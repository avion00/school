import * as React from "react";

import { Input, type InputProps } from "@/components/ui/input";

/** Nepal country code shown as a placeholder hint; values are stored as typed (e.g. "+977 9841234567"). */
const DEFAULT_PREFIX = "+977";

/**
 * Phone number input: tel keyboard on mobile, autocomplete hint, and a
 * "+977 98XXXXXXXX" placeholder. Validation happens in the form schema.
 */
export const PhoneInput = React.forwardRef<HTMLInputElement, Omit<InputProps, "type"> & { prefix?: string }>(
  ({ prefix = DEFAULT_PREFIX, placeholder, ...props }, ref) => (
    <Input
      ref={ref}
      type="tel"
      inputMode="tel"
      autoComplete="tel"
      inputSize="lg"
      placeholder={placeholder ?? `${prefix} 98XXXXXXXX`}
      {...props}
    />
  ),
);
PhoneInput.displayName = "PhoneInput";
