import { useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, BellRing, CheckCheck, Settings, X } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/EmptyState";
import { IconButton } from "@/components/ui/icon-button";
import { ListSkeleton } from "@/components/ui/ListItem";
import { StatusChip } from "@/components/ui/StatusChip";
import { useNotificationCounts, useNotificationList, useUnreadNotifications } from "@/hooks/notifications/useNotifications";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { fadeIn, popIn } from "@/lib/motion";

import { NotificationList } from "./NotificationList";

const LATEST = 8;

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

  const change = (next: boolean) => {
    const box = button.current?.getBoundingClientRect();
    if (next && box) setAnchor({ top: box.bottom + 8, right: Math.max(8, window.innerWidth - box.right) });
    setOpen(next);
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={change}>
      <span className="relative inline-flex">
        <DialogPrimitive.Trigger asChild>
          <IconButton ref={button} icon={Bell} variant="surface" label={unread ? `Notifications, ${unread} unread` : "Notifications"} />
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
              className="pointer-events-none absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-pill bg-primary px-1 text-2xs font-semibold text-primary-foreground ring-2 ring-surface"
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
  return (
    <>
      <header className="flex items-center gap-2 border-b border-border px-4 py-3">
        <DialogPrimitive.Title className="text-title font-semibold text-fg">Notifications</DialogPrimitive.Title>
        {counts.action > 0 && <StatusChip tone="warning">{counts.action} need action</StatusChip>}
        <div className="ml-auto flex items-center gap-1">
          <Button variant="link" size="xs" className="gap-1" disabled={!counts.unread} onClick={() => service?.markAllRead()}>
            <CheckCheck aria-hidden />
            Mark all read
          </Button>
          <DialogPrimitive.Close asChild>
            <IconButton icon={X} label="Close notifications" size="sm" variant="ghost" />
          </DialogPrimitive.Close>
        </div>
      </header>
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
