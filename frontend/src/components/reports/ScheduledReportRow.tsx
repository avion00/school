import { BarChart3, CalendarClock, FileText, Mail, MoreVertical, Pause, Play, RotateCcw, Trash2, Users, type LucideIcon } from "lucide-react";

import { AvatarGroup } from "@/components/ui/avatar-group";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { IconButton } from "@/components/ui/icon-button";
import { IconTile } from "@/components/ui/IconTile";
import { StatusChip, type ChipTone } from "@/components/ui/StatusChip";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

const ICON: Record<"chart" | "file" | "users" | "mail", LucideIcon> = { chart: BarChart3, file: FileText, users: Users, mail: Mail };

/**
 * A saved report that sends itself: icon, name → recipient, schedule chip, on/off
 * and ⋮. The wide layout (My Reports) adds who gets it, the file types and how
 * the last run went, with a retry when it failed.
 */
export function ScheduledReportRow({
  name,
  recipient,
  scheduleLabel,
  icon,
  enabled,
  onToggle,
  onEdit,
  onRun,
  onDelete,
  recipients,
  formats,
  status,
  onRetry,
  retrying,
  pausable,
}: {
  name: string;
  recipient: string;
  scheduleLabel: string;
  icon: keyof typeof ICON;
  enabled: boolean;
  onToggle: () => void;
  onEdit?: () => void;
  onRun?: () => void;
  onDelete?: () => void;
  /** Wide layout: shown as avatars with names. */
  recipients?: string[];
  formats?: string[];
  /** How the last run went. */
  status?: { label: string; tone: ChipTone };
  /** Shown beside a failed status. */
  onRetry?: () => void;
  retrying?: boolean;
  /** Adds Pause / Resume to the menu. */
  pausable?: boolean;
}) {
  const id = `sr-${name.replace(/\W+/g, "-").toLowerCase()}`;
  const wide = Boolean(recipients);
  return (
    <div className="flex items-center gap-3 border-b border-border py-3 last:border-b-0">
      <IconTile icon={ICON[icon]} tone="present" size="lg" />
      {/* In the wide layout the details wrap among themselves; the switch and ⋮ stay on the right. */}
      <div className={cn("flex min-w-0 flex-1 items-center gap-3", wide && "flex-wrap gap-y-1")}>
        <div className={cn("min-w-0 flex-1", wide && "basis-36")}>
          <p id={id} className="text-sm font-semibold text-fg">
            {name}
          </p>
          {!wide && <p className="text-xs text-fg-muted">→ {recipient}</p>}
        </div>
        <span className={cn("rounded-pill bg-surface-muted px-3 py-1 text-center text-xs font-medium text-fg", !wide && "hidden max-w-28 sm:block")}>{scheduleLabel}</span>
        {recipients && (
          <div className="flex w-36 items-center gap-1.5">
            <span aria-hidden>
              <AvatarGroup items={recipients.map((r) => ({ id: r, name: r }))} maxVisible={2} size="xs" />
            </span>
            <span className="truncate text-xs text-fg" title={recipients.join(", ")}>
              {recipients.length > 2 ? `${recipients[0]} +${recipients.length - 1}` : recipients.join(", ")}
            </span>
          </div>
        )}
        {formats && (
          <span className="flex w-14 flex-wrap gap-1">
            {formats.map((f) => (
              <StatusChip key={f} tone={f === "PDF" ? "danger" : "success"}>
                {f}
              </StatusChip>
            ))}
          </span>
        )}
        {status && (
          <span className="flex w-40 items-center gap-2">
            <StatusChip tone={status.tone}>{status.label}</StatusChip>
            {onRetry && (
              <Button permission="reports.export" variant="outline-primary" size="xs" shape="pill" loading={retrying} onClick={onRetry} aria-label={`Retry ${name}`}>
                {!retrying && <RotateCcw aria-hidden />} Retry
              </Button>
            )}
          </span>
        )}
      </div>
      <Switch checked={enabled} onCheckedChange={onToggle} aria-labelledby={id} size="md" />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <IconButton icon={MoreVertical} size="sm" label={`Actions for ${name}`} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {onRun && (
            <DropdownMenuItem onSelect={onRun}>
              <Play className="mr-2 h-4 w-4" aria-hidden />
              Run now
            </DropdownMenuItem>
          )}
          {onEdit && (
            <DropdownMenuItem onSelect={onEdit}>
              <CalendarClock className="mr-2 h-4 w-4" aria-hidden />
              Edit schedule
            </DropdownMenuItem>
          )}
          {pausable && (
            <DropdownMenuItem onSelect={onToggle}>
              {enabled ? <Pause className="mr-2 h-4 w-4" aria-hidden /> : <Play className="mr-2 h-4 w-4" aria-hidden />}
              {enabled ? "Pause" : "Resume"}
            </DropdownMenuItem>
          )}
          {onDelete && (
            <DropdownMenuItem onSelect={onDelete} className="text-danger focus:text-danger">
              <Trash2 className="mr-2 h-4 w-4" aria-hidden />
              Delete
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
