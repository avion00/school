import { cloneElement, isValidElement, useId, type ReactElement, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";

import { fastTransition } from "@/lib/motion";
import { cn } from "@/lib/utils";

interface ControlProps {
  id?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
  "aria-required"?: boolean;
}

/**
 * Label + control + hint/error, the building block of every form.
 * Wires accessibility automatically: the single child control receives `id`,
 * `aria-invalid`, `aria-required` and `aria-describedby` (hint/error). The
 * error is announced (role="alert"). `edited` shows the green "Edited" dot.
 */
export function FormField({
  label,
  hint,
  error,
  required,
  edited,
  labelAside,
  children,
  className,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  required?: boolean;
  /** Shows an "Edited" marker (changed since last save). */
  edited?: boolean;
  /** Extra content on the label row (e.g. a "Same as current" checkbox). */
  labelAside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(" ") || undefined;
  const control = isValidElement<ControlProps>(children)
    ? cloneElement(children as ReactElement<ControlProps>, {
        id: (children.props as ControlProps).id ?? id,
        "aria-invalid": error ? true : undefined,
        "aria-required": required || undefined,
        "aria-describedby": describedBy,
      })
    : children;
  const controlId = isValidElement<ControlProps>(children) ? ((children.props as ControlProps).id ?? id) : undefined;

  return (
    <div className={cn("min-w-0", className)}>
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <label htmlFor={controlId} className="text-sm font-medium text-fg">
          {label}
          {required && (
            <span className="ml-1 text-danger" aria-hidden>
              *
            </span>
          )}
        </label>
        <div className="flex items-center gap-3">
          {labelAside}
          {edited && (
            <span className="flex items-center gap-1.5 text-xs text-success">
              <span aria-hidden className="h-1.5 w-1.5 rounded-pill bg-success" />
              Edited
            </span>
          )}
        </div>
      </div>
      {control}
      {hint && !error && (
        <p id={hintId} className="mt-1.5 text-xs text-fg-muted">
          {hint}
        </p>
      )}
      <AnimatePresence initial={false}>
        {error && (
          <motion.p
            key="error"
            id={errorId}
            role="alert"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={fastTransition}
            className="mt-1.5 text-xs text-danger"
          >
            {error}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
