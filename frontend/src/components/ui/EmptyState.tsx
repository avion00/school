import type { ReactNode } from "react";
import { AlertTriangle, Inbox, RotateCw, WifiOff, type LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { IconTile } from "@/components/ui/IconTile";
import { useOnline } from "@/hooks/useOnline";
import { cn } from "@/lib/utils";

/** "Nothing here yet" placeholder. Fills its container and centers itself. */
export function EmptyState({
  icon = Inbox,
  title,
  description,
  action,
  compact,
  inverse,
  className,
}: {
  icon?: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  /** Smaller paddings for use inside small cards. */
  compact?: boolean;
  /** Light text for brand / dark cards. */
  inverse?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex h-full w-full flex-col items-center justify-center gap-2 text-center",
        compact ? "py-4" : "py-10",
        className,
      )}
    >
      <IconTile icon={icon} tone="neutral" size={compact ? "sm" : "md"} round />
      <p className={cn("text-sm font-medium", inverse ? "text-primary-foreground" : "text-fg")}>{title}</p>
      {description && <p className={cn("max-w-xs text-xs", inverse ? "text-primary-foreground/80" : "text-fg-muted")}>{description}</p>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

/** Failed-to-load placeholder with an optional retry. */
export function ErrorState({
  title: askedTitle = "Couldn't load this",
  description: askedDescription = "Something went wrong while fetching the data.",
  onRetry,
  retrying,
  compact,
  inverse,
  className,
}: {
  title?: string;
  description?: ReactNode;
  onRetry?: () => void;
  retrying?: boolean;
  compact?: boolean;
  /** Light text for brand / dark cards. */
  inverse?: boolean;
  className?: string;
}) {
  // Nothing cached and no connection: say so, rather than blaming the data.
  const online = useOnline();
  const title = online ? askedTitle : "You're offline";
  const description = online ? askedDescription : "This hasn't been loaded yet. Pages you opened before stay readable.";
  return (
    <div
      role="alert"
      className={cn(
        "flex h-full w-full flex-col items-center justify-center gap-2 text-center",
        compact ? "py-4" : "py-10",
        className,
      )}
    >
      <IconTile icon={online ? AlertTriangle : WifiOff} tone={online ? "danger" : "warning"} size={compact ? "sm" : "md"} round />
      <p className={cn("text-sm font-medium", inverse ? "text-primary-foreground" : "text-fg")}>{title}</p>
      {description && <p className={cn("max-w-xs text-xs", inverse ? "text-primary-foreground/80" : "text-fg-muted")}>{description}</p>}
      {onRetry && (
        <Button variant="outline" size="xs" shape="pill" onClick={onRetry} loading={retrying} className="mt-1">
          {!retrying && <RotateCw aria-hidden />}
          Try again
        </Button>
      )}
    </div>
  );
}
