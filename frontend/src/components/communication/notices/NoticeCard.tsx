import { motion } from "framer-motion";
import { AlertTriangle, Archive, CalendarDays, Clock, Copy, Megaphone, Paperclip, Pencil, Pin, PinOff, Printer, RotateCcw, Send, Trash2, Users } from "lucide-react";

import { ChannelIcons } from "@/components/communication/CommBits";
import { NOTICE_CATEGORY, ago, clock, fmtCount, shortDate } from "@/components/communication/meta";
import { Button } from "@/components/ui/button";
import { CardMenu, type CardMenuItem } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { StatusChip } from "@/components/ui/StatusChip";
import { listItemIn } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { NoticeView } from "@/services/noticeService";

export interface NoticeActions {
  onView: () => void;
  onEdit: () => void;
  onPin: (pinned: boolean) => void;
  onArchive: () => void;
  onRestore: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onPublish: () => void;
  onCancel: () => void;
  onPrint: () => void;
}

/**
 * One notice on the board. Variants follow its state: pinned (accent edge),
 * scheduled (tinted, "Send now"), expired / emergency (muted, danger edge).
 */
export function NoticeCard({ notice: n, selected, now, actions }: { notice: NoticeView; selected: boolean; now: string; actions: NoticeActions }) {
  const cat = NOTICE_CATEGORY[n.category];
  const emergency = n.category === "emergency";
  const Icon = n.pinned ? Pin : n.status === "scheduled" ? Clock : emergency ? AlertTriangle : n.eventId ? CalendarDays : Megaphone;
  const menu: CardMenuItem[] = [
    ...(n.status === "published" ? [{ label: n.pinned ? "Unpin" : "Pin to top", icon: n.pinned ? PinOff : Pin, onSelect: () => actions.onPin(!n.pinned) }] : []),
    { label: "Duplicate", icon: Copy, onSelect: actions.onDuplicate },
    { label: "Print", icon: Printer, onSelect: actions.onPrint },
    ...(n.status === "scheduled" ? [{ label: "Cancel schedule", permission: "communication.create" as const, icon: RotateCcw, onSelect: actions.onCancel }] : []),
    ...(n.status === "archived" ? [{ label: "Restore", permission: "communication.edit" as const, icon: RotateCcw, onSelect: actions.onRestore }] : []),
    ...(n.status !== "archived" && n.status !== "draft" ? [{ label: "Archive", permission: "communication.edit" as const, icon: Archive, onSelect: actions.onArchive }] : []),
    ...(n.status === "draft" ? [{ label: "Delete draft", permission: "communication.delete" as const, icon: Trash2, onSelect: actions.onDelete, tone: "danger" as const }] : []),
  ];

  return (
    <motion.article
      layout="position"
      variants={listItemIn}
      initial="hidden"
      animate="show"
      aria-labelledby={`notice-${n.id}`}
      aria-current={selected || undefined}
      className={cn(
        "group relative rounded-card border bg-surface p-card shadow-card transition-shadow duration-normal hover:shadow-card-hover",
        selected ? "border-primary/40 ring-2 ring-primary/20" : "border-border",
        n.pinned && "border-l-4 border-l-primary",
        n.status === "scheduled" && "bg-info-soft/60",
        (n.status === "expired" || n.status === "archived") && (emergency ? "border-l-4 border-l-danger bg-danger-soft/50" : "bg-surface-muted/70"),
      )}
    >
      <div className="flex items-start gap-4">
        <span className={cn("mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-pill", emergency ? "bg-danger-soft text-danger" : n.status === "scheduled" ? "bg-info-soft text-info" : "bg-primary-soft text-primary")}>
          <Icon className="h-4 w-4" aria-hidden />
        </span>
        <div className="min-w-0 flex-1 space-y-2">
          {n.pinned && (
            <StatusChip tone="brand" className="h-5 px-2 text-2xs uppercase tracking-wide">
              Pinned
            </StatusChip>
          )}
          <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
            <h3 id={`notice-${n.id}`} className={cn("min-w-0 flex-1 text-base font-semibold text-fg", (n.status === "expired" || n.status === "archived") && "text-fg/70")}>
              <button type="button" onClick={actions.onView} className="text-left hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
                {n.title}
              </button>
            </h3>
            <ChannelIcons channels={n.channels} />
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-fg-muted">
            <StatusChip tone={cat.tone}>{cat.label}</StatusChip>
            <span className="flex items-center gap-1">
              <Users className="h-3.5 w-3.5" aria-hidden />
              {n.audience.label}
            </span>
            {n.rsvp && n.status === "published" && (
              <StatusChip tone="success">
                <Users className="h-3 w-3" aria-hidden />
                {fmtCount(n.rsvpCount)} attending
              </StatusChip>
            )}
            {n.requireAck && n.status === "published" && <StatusChip tone="neutral">Acknowledgement · {fmtCount(n.ackCount)}</StatusChip>}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-fg-muted">
            {n.status === "scheduled" ? (
              <span className="font-medium text-fg">
                Sends on {shortDate(n.publishAt)}, {clock(n.publishAt)}
              </span>
            ) : n.status === "draft" ? (
              <span>Draft · last edited {ago(n.publishAt < now ? n.publishAt : now, now)}</span>
            ) : (
              <span className="flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" aria-hidden />
                {ago(n.publishAt, now)} by {n.author}
              </span>
            )}
            {n.attachments[0] && (
              <span className="flex items-center gap-1">
                <Paperclip className="h-3.5 w-3.5" aria-hidden />
                {n.attachments[0].name}
              </span>
            )}
            {n.status === "expired" && <StatusChip tone="neutral">Expired</StatusChip>}
            {n.status === "archived" && <StatusChip tone="neutral">Archived</StatusChip>}
          </div>
          {(n.status === "published" || n.status === "expired") && n.recipientCount > 0 && (
            <div className="flex items-center gap-3">
              <ProgressBar value={n.readPct} label={`${n.readPct}% read`} size="xs" className="max-w-[16rem] flex-1" />
              <span className="text-xs tabular text-fg">
                {n.readPct}% read ({fmtCount(n.readCount)} / {fmtCount(n.recipientCount)})
              </span>
            </div>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1.5 self-center">
          {n.status === "scheduled" ? (
            <Button permission="communication.create" size="sm" shape="pill" variant="primary" onClick={actions.onPublish} className="bg-info hover:bg-info/90">
              <Send aria-hidden />
              Send now
            </Button>
          ) : n.status === "draft" ? (
            <>
              <Button permission="communication.edit" size="sm" shape="pill" variant="outline" onClick={actions.onEdit}>
                <Pencil aria-hidden />
                Edit
              </Button>
              <Button permission="communication.create" size="sm" shape="pill" onClick={actions.onPublish}>
                Publish
              </Button>
            </>
          ) : (
            <>
              <Button size="sm" shape="pill" variant="outline" onClick={actions.onView} aria-label={`View ${n.title}`}>
                View
              </Button>
              {n.status === "published" && (
                <Button permission="communication.edit" size="sm" shape="pill" variant="outline" onClick={actions.onEdit} className="hidden sm:inline-flex">
                  Edit
                </Button>
              )}
              {n.status === "published" && (
                <Button size="sm" shape="pill" variant="outline" onClick={() => actions.onPin(!n.pinned)} className="hidden md:inline-flex">
                  {n.pinned ? "Unpin" : "Pin"}
                </Button>
              )}
            </>
          )}
          <CardMenu items={menu} label={`More actions for ${n.title}`} />
        </div>
      </div>
    </motion.article>
  );
}
