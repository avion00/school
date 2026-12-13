import { cloneElement, isValidElement, useId, type ReactElement, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { fastTransition } from "@/lib/motion";
import { isSettingKey, settingDef, type SettingKey } from "@/lib/settings/schema";
import { cn } from "@/lib/utils";
import type { SettingSource } from "@/types/settings";

import { SourceBadge } from "./SourceBadge";

interface ControlProps {
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
  "aria-labelledby"?: string;
}

/**
 * One setting: its name, a line on what it does, the control, where the value
 * comes from and a way back to the inherited one. The help, error and warning
 * are linked to the control; errors and warnings are announced.
 */
export function SettingRow({
  settingKey,
  label,
  help,
  source,
  roleId,
  enforced,
  onReset,
  resetLabel = "Reset to school default",
  error,
  warning,
  edited,
  group,
  stacked,
  inline,
  aside,
  children,
  className,
}: {
  /** Fills the label and help from the registry, and lets search link here. */
  settingKey?: SettingKey | string;
  label?: ReactNode;
  help?: ReactNode;
  source?: SettingSource;
  roleId?: string;
  /** The platform holds this value: "Set by platform (min 10)". */
  enforced?: string;
  onReset?: () => void;
  resetLabel?: string;
  error?: string;
  warning?: string;
  edited?: boolean;
  /** The control is several controls (radio group, checkboxes, a custom widget). */
  group?: boolean;
  /** Control under the text at every width (wide controls). */
  stacked?: boolean;
  /** The control stays beside the text at every width (a switch). */
  inline?: boolean;
  /** Next to the label (a chip, a lock icon). */
  aside?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const id = useId();
  const def = settingKey && isSettingKey(settingKey) ? settingDef(settingKey) : null;
  const title = label ?? def?.label;
  const hint = help ?? def?.help;
  const [labelId, helpId, errorId, warningId] = [`${id}-label`, `${id}-help`, `${id}-error`, `${id}-warning`];
  const describedBy = [hint ? helpId : null, error ? errorId : null, warning ? warningId : null].filter(Boolean).join(" ") || undefined;
  const single = !group && isValidElement<ControlProps>(children);
  const controlId = single ? ((children as ReactElement<ControlProps>).props.id ?? id) : undefined;
  const control = single ? cloneElement(children as ReactElement<ControlProps>, { id: controlId, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined, "aria-labelledby": labelId }) : children;

  const message = (key: string, messageId: string, text: string | undefined, tone: "text-danger" | "text-warning") => (
    <AnimatePresence initial={false}>
      {text && (
        <motion.p key={key} id={messageId} role="alert" initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={fastTransition} className={cn("mt-2 flex items-start gap-1.5 text-xs", tone)}>
          <AlertTriangle aria-hidden className="mt-px h-3.5 w-3.5 shrink-0" />
          {text}
        </motion.p>
      )}
    </AnimatePresence>
  );

  return (
    <div data-setting={settingKey} className={cn("setting-row relative scroll-mt-24 py-4 first:pt-0 last:pb-0", className)}>
      {/* Side by side while the row itself has room, not the window: a column beside a preview is narrow even on a wide screen. */}
      <div className={cn(stacked ? "space-y-2.5" : "flex items-start gap-x-6 gap-y-2.5", !stacked && !inline && "flex-wrap")}>
        <div className={cn("min-w-0", !stacked && (inline ? "flex-1" : "grow-[999] basis-[14rem]"))}>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <label id={labelId} htmlFor={controlId} className="text-sm font-medium text-fg">
              {title}
            </label>
            {(source || enforced) && <SourceBadge source={source ?? "enforced"} roleId={roleId} enforced={enforced} />}
            {edited && (
              <span className="flex items-center gap-1.5 text-xs text-success">
                <span aria-hidden className="h-1.5 w-1.5 rounded-pill bg-success" />
                Edited
              </span>
            )}
            {aside}
          </div>
          {hint && (
            <p id={helpId} className="mt-1 text-xs text-fg-muted">
              {hint}
            </p>
          )}
          {onReset && (
            <Button variant="link" size="xs" className="mt-1 h-auto gap-1 p-0" onClick={onReset}>
              <RotateCcw aria-hidden />
              {resetLabel}
            </Button>
          )}
        </div>
        <div className={cn("min-w-0", !stacked && (inline ? "shrink-0" : "grow basis-[20rem]"))} {...(group ? { role: "group", "aria-labelledby": labelId, "aria-describedby": describedBy } : {})}>
          {control}
        </div>
      </div>
      {message("error", errorId, error, "text-danger")}
      {message("warning", warningId, warning, "text-warning")}
    </div>
  );
}

/** A card of setting rows separated by hairlines. */
export function SettingsCard({ title, icon, subtitle, actions, children, className }: { title: string; icon?: React.ComponentProps<typeof Card>["icon"]; subtitle?: string; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Card title={title} icon={icon} subtitle={subtitle} actions={actions} wrapHeader className={cn("focus-within:z-20", className)}>
      <div className="divide-y divide-border">{children}</div>
    </Card>
  );
}
