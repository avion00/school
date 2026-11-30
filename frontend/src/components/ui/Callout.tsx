import type { ReactNode } from "react";
import { AlertTriangle, Info, Lightbulb, OctagonAlert, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

const TONE = {
  info: { box: "border-info/25 bg-info-soft text-fg", icon: "text-info", Icon: Info },
  warning: { box: "border-warning/30 bg-warning-soft text-fg", icon: "text-warning", Icon: AlertTriangle },
  danger: { box: "border-danger/25 bg-danger-soft text-fg", icon: "text-danger", Icon: OctagonAlert },
  tip: { box: "border-transparent bg-primary-dark text-primary-foreground", icon: "text-accent-gold", Icon: Lightbulb },
} as const;

/** Inline note: info, warning ("cannot be undone"), danger zone or a tip. */
export function Callout({
  tone = "info",
  icon,
  title,
  children,
  actions,
  className,
}: {
  tone?: keyof typeof TONE;
  icon?: LucideIcon;
  title?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  const t = TONE[tone];
  const Icon = icon ?? t.Icon;
  return (
    <div role={tone === "danger" || tone === "warning" ? "note" : undefined} className={cn("relative overflow-hidden rounded-tile border p-4", t.box, className)}>
      <div className="flex items-start gap-3">
        <Icon className={cn("mt-0.5 h-6 w-6 shrink-0", t.icon)} aria-hidden />
        <div className="min-w-0 flex-1">
          {title && <p className={cn("text-base font-semibold", tone === "danger" ? "text-danger" : "")}>{title}</p>}
          {children && <div className={cn("text-body", title && "mt-1", tone === "tip" ? "text-primary-foreground/90" : "text-fg-muted")}>{children}</div>}
          {actions && <div className="mt-4 flex flex-wrap gap-3">{actions}</div>}
        </div>
      </div>
    </div>
  );
}
