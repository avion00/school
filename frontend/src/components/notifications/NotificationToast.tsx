/** The card shown when a notification arrives: who or what, the words, one action. */
import { BellOff, X } from "lucide-react";

import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { CATEGORY_LABEL, type Notification } from "@/lib/notifications/types";
import { cn } from "@/lib/utils";

import { CATEGORY_ICON, PRIORITY_TILE } from "./meta";

/** Whose picture to show: the sender of a message, or the person who did it. */
function senderOf(n: Notification): string | null {
  const from = n.type.startsWith("message-") ? n.data.person : n.source.kind === "person" ? n.actor?.name : null;
  // "Nirmal Tuladhar (parent)" is drawn as Nirmal Tuladhar.
  return typeof from === "string" ? from.replace(/\s*\(.*\)$/, "") : null;
}

export function NotificationToast({ notification: n, actionLabel, onAction, onClose, onMute }: { notification: Notification; actionLabel: string | null; onAction: () => void; onClose: () => void; /** Stops pop-ups; notifications still collect in the bell. */ onMute?: () => void }) {
  const Icon = CATEGORY_ICON[n.category];
  const person = senderOf(n);
  const urgent = n.priority === "urgent";

  return (
    <div className="notice-toast flex min-w-0 items-start gap-3">
      {person ? (
        <span aria-hidden className="relative shrink-0">
          <PersonAvatar name={person} size="lg" />
          <span className="absolute -bottom-1 -right-1 flex rounded-pill bg-surface p-0.5">
            <span className={cn("flex h-5 w-5 items-center justify-center rounded-pill", PRIORITY_TILE[n.priority])}>
              <Icon className="h-3 w-3" />
            </span>
          </span>
        </span>
      ) : (
        <span aria-hidden className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-tile", PRIORITY_TILE[n.priority])}>
          <Icon className="h-5 w-5" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className={cn("flex items-center gap-1.5 pr-14 text-2xs font-semibold uppercase tracking-wider", urgent ? "text-priority-urgent" : "text-fg-muted")}>
          <span className="truncate">
            {urgent ? "Urgent · " : ""}
            {CATEGORY_LABEL[n.category]}
          </span>
          <span aria-hidden className="font-medium normal-case tracking-normal text-fg-muted">
            · now
          </span>
        </p>
        <p className="mt-1 line-clamp-2 text-sm font-semibold leading-snug text-fg">{n.title}</p>
        {n.detail && <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-fg-muted">{n.detail}</p>}
        {actionLabel && (
          <Button size="xs" shape="pill" className="mt-2.5" onClick={onAction}>
            {actionLabel}
          </Button>
        )}
      </div>
      {onMute && (
        <button
          type="button"
          aria-label="Mute pop-ups"
          title="Mute pop-ups"
          onClick={onMute}
          className="absolute right-9 top-2 flex h-6 w-6 items-center justify-center rounded-pill text-fg-muted transition-[background-color,color,transform] duration-fast hover:bg-surface-muted hover:text-fg active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
        >
          <BellOff aria-hidden className="h-3.5 w-3.5" />
        </button>
      )}
      <button
        type="button"
        aria-label="Dismiss notification"
        title="Dismiss"
        onClick={onClose}
        className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-pill text-fg-muted transition-colors duration-fast hover:bg-surface-muted hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
      >
        <X aria-hidden className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
