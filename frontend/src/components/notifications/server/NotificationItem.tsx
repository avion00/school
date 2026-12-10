import {
  Archive, ArchiveRestore, CheckCircle2, ExternalLink, Eye, MoreVertical, XCircle,
} from "lucide-react";
import { useNavigate } from "react-router-dom";

import { NotificationPriorityBadge } from "@/components/notifications/server/NotificationPriorityBadge";
import { iconFor } from "@/components/notifications/server/notificationIcons";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { isApproval } from "@/api/notifications";
import type { AppNotification } from "@/api/types/notifications";
import { cn } from "@/lib/utils";

function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.round(diffMs / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return `${days}d ago`;
}

export function NotificationItem({
  notification, selected, onToggleSelect, onOpen, onToggleRead, onArchive, onRestore,
}: {
  notification: AppNotification;
  selected: boolean;
  onToggleSelect: () => void;
  onOpen: () => void;
  onToggleRead: () => void;
  onArchive: () => void;
  onRestore: () => void;
}) {
  const navigate = useNavigate();
  const n = notification;
  const Icon = iconFor(n.category, n.type);
  const isUnread = n.status === "unread";
  const isArchived = n.status === "archived";
  const showOpen = isApproval(n) && !!n.actionUrl && !isArchived;

  return (
    <div
      className={cn(
        "t-content-in group flex gap-3 rounded-xl border p-3.5 transition-colors duration-150",
        isUnread ? "border-primary/20 bg-primary/[0.04]" : "border-border/60 bg-card",
        isArchived && "opacity-70",
        "hover:border-primary/30",
      )}
    >
      <div className="flex shrink-0 items-start pt-0.5">
        <Checkbox checked={selected} onCheckedChange={onToggleSelect} aria-label={`Select ${n.title}`} />
      </div>

      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-start gap-3 text-left">
        <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10">
          <Icon className="h-[18px] w-[18px] text-primary" />
          {isUnread && <span className="t-badge-dot absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-primary ring-2 ring-card" />}
        </span>

        <div className="min-w-0 flex-1">
          <p className={cn("truncate text-[0.8125rem] leading-snug", isUnread ? "font-semibold text-foreground" : "font-medium text-foreground/80")}>
            {n.title}
          </p>
          <p className="mt-0.5 line-clamp-2 text-[0.75rem] leading-relaxed text-muted-foreground">{n.description}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[0.6875rem] text-muted-foreground">
            <span className="rounded-md bg-muted px-1.5 py-0.5">{n.category}</span>
            <NotificationPriorityBadge priority={n.priority} />
            {n.relatedModule && <span>· {n.relatedModule}</span>}
            <span>· {timeAgo(n.createdAt)}</span>
          </div>
        </div>
      </button>

      <div className="flex shrink-0 items-start gap-1.5">
        {showOpen ? (
          <Button size="sm" variant="outline" className="h-7 gap-1 border-amber-300 text-[0.71875rem] text-amber-700 hover:bg-amber-50 dark:text-amber-400" onClick={() => { onOpen(); navigate(n.actionUrl); }}>
            <ExternalLink className="h-3.5 w-3.5" /> Review
          </Button>
        ) : (
          <Button size="sm" variant="outline" className="h-7 gap-1 text-[0.71875rem]" onClick={onOpen}>
            <Eye className="h-3.5 w-3.5" /> View
          </Button>
        )}

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground"><MoreVertical className="h-4 w-4" /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuItem onClick={onOpen}><Eye className="h-3.5 w-3.5" /> View</DropdownMenuItem>
            <DropdownMenuItem onClick={onToggleRead}>
              {isUnread ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
              Mark as {isUnread ? "read" : "unread"}
            </DropdownMenuItem>
            {n.actionUrl && (
              <DropdownMenuItem onClick={() => { onOpen(); navigate(n.actionUrl); }}><ExternalLink className="h-3.5 w-3.5" /> Open related page</DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            {isArchived
              ? <DropdownMenuItem onClick={onRestore}><ArchiveRestore className="h-3.5 w-3.5" /> Restore</DropdownMenuItem>
              : <DropdownMenuItem onClick={onArchive}><Archive className="h-3.5 w-3.5" /> Archive</DropdownMenuItem>}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
