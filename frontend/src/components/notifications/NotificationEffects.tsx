/**
 * What happens as notifications arrive: cards by priority (held back while the
 * person is typing), an announcement for urgent ones, the digest / escalation /
 * archive schedulers, and in development an occasional new one.
 */
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { useNotificationService } from "@/hooks/notifications/useNotifications";
import type { Notification } from "@/lib/notifications/types";
import { popupsMuted, setPopupsMuted } from "@/lib/notifications/popupMute";
import { currentSubject } from "@/services/accessSession";

import { NotificationToast } from "./NotificationToast";
import { simulationOn } from "./simulation";

const SCHEDULER_MS = 30_000;
const STREAM_MS = 90_000;
/** Quiet this long after the last key press counts as idle. */
const IDLE_MS = 3_000;
const isTyping = () => {
  const el = document.activeElement as HTMLElement | null;
  if (!el) return false;
  if (el.isContentEditable || el.tagName === "TEXTAREA") return true;
  return el.tagName === "INPUT" && !["checkbox", "radio", "button", "submit", "range"].includes((el as HTMLInputElement).type);
};

export function NotificationEffects() {
  const service = useNotificationService();
  const navigate = useNavigate();
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => {
    if (!service) return;
    let queue: Notification[] = [];
    let timer = 0;
    let lastKey = 0;
    const typed = () => (lastKey = Date.now());

    const show = (n: Notification) => {
      const open = () => {
        toast.dismiss(n.id);
        service.markRead([n.id]);
        if (n.record) navigate(n.record.route);
      };
      const primary = n.actions[0];
      // Decisions are taken where the details can be read; the card leads there.
      const label = primary?.kind === "open" ? primary.label : n.priority === "urgent" ? "Open" : n.priority === "action" ? "Review" : n.record ? "View" : null;
      const duration = n.priority === "urgent" ? Infinity : n.priority === "action" ? 9000 : 5000;
      if (n.priority === "urgent") setAnnouncement(`Urgent: ${n.title}`);
      const mute = () => {
        setPopupsMuted(true);
        toast.dismiss();
        toast("Pop-ups muted", {
          description: "New notifications still collect under the bell. Urgent ones will still pop up.",
          action: { label: "Undo", onClick: () => setPopupsMuted(false) },
        });
      };
      toast.custom((id) => <NotificationToast notification={n} actionLabel={label} onAction={open} onClose={() => toast.dismiss(id)} onMute={mute} />, { id: n.id, duration });
    };

    const flush = () => {
      window.clearTimeout(timer);
      if (!queue.length) return;
      // Don't interrupt someone filling in a form: wait until they pause.
      if (isTyping() && Date.now() - lastKey < IDLE_MS) {
        timer = window.setTimeout(flush, 1000);
        return;
      }
      const batch = queue;
      queue = [];
      const urgent = batch.filter((n) => n.priority === "urgent");
      // Muted: only urgent ones pop up; the rest wait under the bell.
      const rest = popupsMuted() ? [] : batch.filter((n) => n.priority !== "urgent");
      urgent.slice(0, 3).forEach(show);
      if (rest.length > 3) toast.info(`${rest.length} new notifications`, { action: { label: "See them", onClick: () => navigate("/notifications") } });
      else rest.forEach(show);
    };

    const off = service.onArrive((list) => {
      const mine = list.filter((n) => n.recipientId === currentSubject().id);
      if (!mine.length) return;
      queue.push(...mine);
      flush();
    });
    window.addEventListener("keydown", typed, true);

    const visible = () => document.visibilityState === "visible";
    const schedule = window.setInterval(() => visible() && void service.runSchedulers(), SCHEDULER_MS);
    void service.runSchedulers();
    let stream = 0;
    if (import.meta.env.DEV) {
      stream = window.setInterval(() => {
        if (visible() && simulationOn()) void import("@/services/notificationStream").then((m) => m.simulateOne());
      }, STREAM_MS);
    }
    return () => {
      off();
      window.removeEventListener("keydown", typed, true);
      window.clearTimeout(timer);
      window.clearInterval(schedule);
      window.clearInterval(stream);
    };
  }, [service, navigate]);

  return (
    <div role="status" aria-live="assertive" className="sr-only">
      {announcement}
    </div>
  );
}
