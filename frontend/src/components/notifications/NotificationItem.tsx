import { useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlarmClock, Archive, ArchiveRestore, BellOff, Check, ChevronDown, MailOpen, Mail, MoreVertical, Settings2, Sunrise } from "lucide-react";

import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { Dropdown, type DropdownItem } from "@/components/ui/Dropdown";
import { IconButton } from "@/components/ui/icon-button";
import { IconTile } from "@/components/ui/IconTile";
import { StatusChip } from "@/components/ui/StatusChip";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTime, formatRelative } from "@/lib/format";
import { fastTransition, transition } from "@/lib/motion";
import { isMutable, ruleOf } from "@/lib/notifications/rules";
import { CATEGORY_LABEL, PRIORITY_LABEL, type Notification, type NotificationAction } from "@/lib/notifications/types";
import { cn } from "@/lib/utils";

import { CATEGORY_ICON, PRIORITY_CHIP, PRIORITY_TILE } from "./meta";
import type { ActionState } from "./useNotificationActions";

export type ItemMenuChoice = "read" | "unread" | "snooze-hour" | "snooze-tomorrow" | "mute" | "archive" | "restore";

const VARIANT: Record<NotificationAction["kind"], "primary" | "outline" | "soft"> = { approve: "primary", pay: "primary", reject: "outline", download: "soft", open: "soft", custom: "soft" };

/**
 * One notification: what it is (tile and chip), who or what caused it, what can
 * be done, and — on the full page — the rest behind the round arrow.
 * `compact` is the bell's dropdown.
 */
export function NotificationItem({
  notification: n,
  now,
  state,
  onAction,
  onOpen,
  onMenu,
  selected,
  onSelectedChange,
  compact,
}: {
  notification: Notification;
  /** The notification clock, for "5 minutes ago". */
  now: string;
  state?: ActionState;
  onAction: (action: NotificationAction, reason?: string) => void;
  onOpen: () => void;
  onMenu?: (choice: ItemMenuChoice) => void;
  selected?: boolean;
  onSelectedChange?: (selected: boolean) => void;
  compact?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const [rejecting, setRejecting] = useState<NotificationAction | null>(null);
  const [reason, setReason] = useState("");
  const unread = !n.readAt;
  const done = !!n.resolvedAt;
  const busy = state?.status === "busy" ? state.actionId : null;
  const actions = done ? [] : n.actions;
  const chip = done ? `${n.outcome ?? "Done"} · by ${n.resolvedBy}` : n.priority === "info" ? null : PRIORITY_LABEL[n.priority];
  const when = formatRelative(n.createdAt, { now: new Date(now).getTime() });

  const menu: DropdownItem<ItemMenuChoice>[] = [
    unread ? { value: "read", label: "Mark as read", icon: MailOpen } : { value: "unread", label: "Mark as unread", icon: Mail },
    ...(n.archivedAt
      ? [{ value: "restore" as const, label: "Move back to inbox", icon: ArchiveRestore }]
      : [
          { value: "snooze-hour" as const, label: "Snooze for 1 hour", icon: AlarmClock, separated: true },
          { value: "snooze-tomorrow" as const, label: "Snooze until tomorrow", icon: Sunrise },
        ]),
    ...(isMutable(n.type) ? [{ value: "mute" as const, label: "Mute this type", icon: BellOff }] : []),
    ...(n.archivedAt ? [] : [{ value: "archive" as const, label: "Archive", icon: Archive, separated: true }]),
  ];

  let who: ReactNode = null;
  if (n.source.kind === "auto") {
    who = (
      <span className="inline-flex items-center gap-1">
        <Settings2 aria-hidden className="h-3.5 w-3.5" />
        Auto
      </span>
    );
  } else if (n.actor) {
    who = (
      <span className="inline-flex min-w-0 items-center gap-1.5">
        <PersonAvatar name={n.actor.name} size="xs" />
        <span className="truncate">{n.actor.name}</span>
      </span>
    );
  }

  return (
    <div className={cn("relative flex gap-3 rounded-tile px-2 py-3 transition-colors duration-fast", unread ? "bg-primary-soft/40" : "hover:bg-surface-muted/60", selected && "bg-primary-soft")}>
      {onSelectedChange && <Checkbox className="mt-3" checked={!!selected} onCheckedChange={(v) => onSelectedChange(v === true)} aria-label={`Select “${n.title}”`} />}
      <IconTile icon={CATEGORY_ICON[n.category]} size={compact ? "md" : "lg"} className={PRIORITY_TILE[done ? "done" : n.priority]} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <button type="button" onClick={onOpen} className={cn("min-w-0 max-w-full rounded-control text-left text-sm text-fg hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60", unread ? "font-semibold" : "font-medium")}>
            {unread && <span className="sr-only">Unread: </span>}
            {n.title}
          </button>
          {chip && (
            <StatusChip tone={done ? (n.outcome === "Approved" || !n.outcome ? "success" : "neutral") : PRIORITY_CHIP[n.priority]} className={cn(done && "gap-1")}>
              {done && <Check aria-hidden className="h-3 w-3" />}
              {chip}
            </StatusChip>
          )}
        </div>
        {n.detail && <p className={cn("mt-0.5 text-xs text-fg-muted", compact || !expanded ? "line-clamp-1" : "")}>{n.detail}</p>}
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-fg-muted">
          {who}
          {who && <span aria-hidden>·</span>}
          <time dateTime={n.createdAt} title={formatDateTime(n.createdAt)}>
            {when}
          </time>
          {!compact && (
            <>
              <span aria-hidden>·</span>
              <span>{CATEGORY_LABEL[n.category]}</span>
            </>
          )}
        </p>

        <AnimatePresence initial={false}>
          {expanded && (
            <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={fastTransition} className="mt-2 space-y-2">
              <div className="flex flex-wrap gap-1.5">
                <StatusChip tone="neutral">{ruleOf(n.type)?.label ?? "Update"}</StatusChip>
                {n.source.kind === "auto" && <StatusChip tone="neutral">Rule: {n.source.rule}</StatusChip>}
                {n.members.length > 1 && <StatusChip tone="neutral">{n.members.length} items</StatusChip>}
                {n.escalation.level > 0 && <StatusChip tone="warning">Reminder sent</StatusChip>}
              </div>
              <p className="text-xs text-fg-muted">
                {formatDateTime(n.createdAt)}
                {done && ` · ${n.outcome} by ${n.resolvedBy}, ${formatDateTime(n.resolvedAt!)}`}
              </p>
              {n.record && (
                <Button variant="link" size="xs" className="h-auto p-0" onClick={onOpen}>
                  Open the record
                </Button>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence initial={false}>
          {(actions.length > 0 || state?.status === "done") && (
            <motion.div key={state?.status === "done" ? "done" : "actions"} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={transition} className="mt-2 flex flex-wrap items-center gap-2">
              {state?.status === "done" ? (
                <span role="status" className="inline-flex items-center gap-1.5 text-xs font-medium text-success">
                  <Check aria-hidden className="h-4 w-4" />
                  {state.outcome}
                </span>
              ) : (
                actions.map((a) => (
                  <Button key={a.id} size="xs" shape="pill" variant={VARIANT[a.kind]} loading={busy === a.id} disabled={!!busy && busy !== a.id} onClick={() => (a.kind === "reject" ? setRejecting(a) : onAction(a))}>
                    {a.label}
                  </Button>
                ))
              )}
            </motion.div>
          )}
        </AnimatePresence>
        {state?.status === "failed" && (
          <p role="alert" className="mt-1.5 text-xs text-danger">
            {state.reason}
          </p>
        )}
      </div>
      {!compact && (
        <div className="flex shrink-0 items-start gap-1">
          {onMenu && (
            <Dropdown<ItemMenuChoice>
              onSelect={onMenu}
              items={menu}
              trigger={<IconButton icon={MoreVertical} label={`More for “${n.title}”`} size="sm" variant="ghost" />}
            />
          )}
          <IconButton icon={ChevronDown} label={expanded ? "Show less" : "Show more"} size="sm" variant="outline" aria-expanded={expanded} className={cn("[&_svg]:transition-transform [&_svg]:duration-fast", expanded && "[&_svg]:rotate-180")} onClick={() => setExpanded((e) => !e)} />
        </div>
      )}
      <ConfirmDialog
        open={!!rejecting}
        onOpenChange={(o) => !o && setRejecting(null)}
        variant="danger"
        title={`${rejecting?.label ?? "Reject"}: ${n.title}?`}
        description="The person who asked is told. You can add a reason."
        confirmLabel={rejecting?.label ?? "Reject"}
        onConfirm={() => {
          const action = rejecting!;
          setRejecting(null);
          onAction(action, reason);
          setReason("");
        }}
      >
        <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (optional)" aria-label="Reason" rows={3} />
      </ConfirmDialog>
    </div>
  );
}
