import { loadNotifications } from "@/hooks/notifications/useNotifications";
import type { Notification } from "@/lib/notifications/types";

import type { ItemMenuChoice } from "./NotificationItem";

/** Applies a ⋮ choice and says what happened. */
export async function applyMenuChoice(n: Notification, choice: ItemMenuChoice) {
  const service = await loadNotifications();
  const { toast } = await import("sonner");
  switch (choice) {
    case "read":
      return service.markRead([n.id]);
    case "unread":
      return service.markUnread([n.id]);
    case "archive":
      service.archive([n.id]);
      return toast.success("Archived.", { action: { label: "Undo", onClick: () => service.unarchive([n.id]) } });
    case "restore":
      return service.unarchive([n.id]);
    case "snooze-hour":
    case "snooze-tomorrow":
      service.snooze([n.id], choice === "snooze-hour" ? "hour" : "tomorrow");
      return toast.success(choice === "snooze-hour" ? "Snoozed for an hour." : "Snoozed until tomorrow morning.");
    case "mute":
      service.setMuted(n.type, true);
      return toast.success("Muted. New ones like this won't arrive.", { description: "Change it in Settings › My Notifications.", action: { label: "Undo", onClick: () => service.setMuted(n.type, false) } });
  }
}
