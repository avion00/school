import { forwardRef, useRef, useState, type ComponentProps } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, BellOff, BellRing, CheckCheck, Settings, X, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/EmptyState";
import { IconButton } from "@/components/ui/icon-button";
import { ListSkeleton } from "@/components/ui/ListItem";
import { StatusChip } from "@/components/ui/StatusChip";
import { useNotificationCounts, useNotificationList, useUnreadNotifications } from "@/hooks/notifications/useNotifications";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { fadeIn, popIn } from "@/lib/motion";
import { setPopupsMuted, usePopupsMuted } from "@/lib/notifications/popupMute";
import { cn } from "@/lib/utils";

import { NotificationList } from "./NotificationList";

const LATEST = 8;

/** The bell, or a bell-slash while pop-ups are muted; swaps with a small turn and fade. */
const BellIcon = forwardRef<SVGSVGElement, ComponentProps<LucideIcon>>(function BellIcon(props, ref) {
  const muted = usePopupsMuted();
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.span
        key={muted ? "off" : "on"}
        className="inline-flex"
        initial={{ opacity: 0, scale: 0.6, rotate: muted ? -30 : 30 }}
        animate={{ opacity: 1, scale: 1, rotate: 0 }}
        exit={{ opacity: 0, scale: 0.6, rotate: muted ? 30 : -30 }}
        transition={{ type: "spring", stiffness: 420, damping: 24 }}
      >
        {muted ? <BellOff ref={ref} {...props} /> : <Bell ref={ref} {...props} />}
      </motion.span>
    </AnimatePresence>
  );
}) as unknown as LucideIcon;

/**
 * The topbar bell: an unread badge that pops when it changes, and the latest
 * notifications with their buttons. A dropdown under the bell on a desktop, a
 * full-screen sheet on a phone.
 */
export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState({ top: 0, right: 0 });
  const button = useRef<HTMLButtonElement>(null);
  const wide = useMediaQuery("(min-width: 640px)");
  const unread = useUnreadNotifications();
  const muted = usePopupsMuted();

  const change = (next: boolean) => {
    const box = button.current?.getBoundingClientRect();
    if (next && box) setAnchor({ top: box.bottom + 8, right: Math.max(8, window.innerWidth - box.right) });
    setOpen(next);
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={change}>
      <span className="relative inline-flex">
        <DialogPrimitive.Trigger asChild>
          <IconButton
            ref={button}
            icon={BellIcon}
            variant="surface"
            className={cn(muted && "text-fg-muted")}
            title={muted ? "Notifications (pop-ups muted)" : "Notifications"}
            label={`${unread ? `Notifications, ${unread} unread` : "Notifications"}${muted ? ", pop-ups muted" : ""}`}
          />
        </DialogPrimitive.Trigger>
        <AnimatePresence>
          {unread > 0 && (
            <motion.span
              key={unread}
              aria-hidden
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.4, opacity: 0 }}
              transition={{ type: "spring", stiffness: 520, damping: 22 }}
              className={cn(
                "pointer-events-none absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-pill px-1 text-2xs font-semibold ring-2 ring-surface transition-colors duration-normal",
                muted ? "bg-fg-muted text-surface" : "bg-primary text-primary-foreground",
              )}
            >
              {unread > 99 ? "99+" : unread}
            </motion.span>
          )}
        </AnimatePresence>
      </span>
      {/* Entrance only, so the dropdown always closes at once (see the search palette). */}
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay asChild>
          <motion.div variants={fadeIn} initial="hidden" animate="show" className="fixed inset-0 z-50 bg-fg/20 sm:bg-transparent" />
        </DialogPrimitive.Overlay>
        <DialogPrimitive.Content asChild aria-describedby={undefined}>
          <motion.div
            variants={popIn}
            initial="hidden"
            animate="show"
            style={wide ? { top: anchor.top, right: anchor.right, maxHeight: `calc(100vh - ${anchor.top + 16}px)`, transformOrigin: "top right" } : undefined}
            className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-surface shadow-pop focus:outline-none sm:inset-auto sm:w-[27rem] sm:rounded-card sm:border sm:border-border"
          >
            <Panel onClose={() => setOpen(false)} />
          </motion.div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/** Only mounted while open, so a closed bell redraws just its badge. */
function Panel({ onClose }: { onClose: () => void }) {
  const { data, ready, service } = useNotificationList({ tab: "all" });
  const counts = useNotificationCounts();
  const muted = usePopupsMuted();
  return (
    <>
      <header className="flex items-center gap-2 border-b border-border px-4 py-3">
        <DialogPrimitive.Title className="text-title font-semibold text-fg">Notifications</DialogPrimitive.Title>
        {counts.action > 0 && <StatusChip tone="warning">{counts.action} need action</StatusChip>}
        <div className="ml-auto flex items-center gap-0.5">
          <IconButton icon={CheckCheck} label="Mark all read" title="Mark all read" size="sm" variant="ghost" disabled={!counts.unread} onClick={() => service?.markAllRead()} />
          <IconButton
            icon={muted ? BellOff : Bell}
            label={muted ? "Turn pop-ups back on" : "Mute pop-ups"}
            title={muted ? "Turn pop-ups back on" : "Mute pop-ups (they still collect here)"}
            size="sm"
            variant="ghost"
            aria-pressed={muted}
            className={cn("rounded-pill", muted && "bg-surface-muted text-fg")}
            onClick={() => setPopupsMuted(!muted)}
          />
          <DialogPrimitive.Close asChild>
            <IconButton icon={X} label="Close notifications" size="sm" variant="ghost" />
          </DialogPrimitive.Close>
        </div>
      </header>
      <AnimatePresence initial={false}>
        {muted && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="shrink-0 overflow-hidden border-b border-border bg-surface-muted/60"
          >
            <div className="flex items-center gap-2 px-4 py-2 text-xs text-fg-muted">
              <BellOff className="h-3.5 w-3.5 shrink-0" aria-hidden />
              <span className="min-w-0 flex-1 truncate" title="Urgent notifications still pop up.">Pop-ups muted · notifications still collect here</span>
              <Button variant="link" size="xs" className="shrink-0 px-0" onClick={() => setPopupsMuted(false)}>
                Turn on
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-3">
        {!ready ? (
          <ListSkeleton rows={5} className="px-2" />
        ) : data.length ? (
          <NotificationList items={data.slice(0, LATEST)} now={service!.now()} compact earlier onNavigate={onClose} />
        ) : (
          <EmptyState icon={BellRing} title="You're all caught up" description="New approvals, alerts and updates appear here." compact />
        )}
      </div>
      <footer className="flex items-center gap-2 border-t border-border p-3">
        <Button asChild shape="pill" className="flex-1">
          <Link to="/notifications" onClick={onClose}>
            View all
          </Link>
        </Button>
        <Button asChild shape="pill" variant="outline-primary">
          <Link to="/settings/notifications" onClick={onClose}>
            <Settings aria-hidden />
            My Notifications
          </Link>
        </Button>
      </footer>
    </>
  );
}
