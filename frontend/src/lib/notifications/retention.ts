/** Old notifications are filed away: done ones after a week, the rest after the school's period. */
import { minutesBetween } from "./time";
import type { Notification } from "./types";

export interface NotificationRetention {
  archiveDays: number;
  doneDays: number;
}

export const DEFAULT_NOTIFICATION_RETENTION: NotificationRetention = { archiveDays: 90, doneDays: 7 };

const DAY = 24 * 60;

export function applyRetention(list: Notification[], now: string, rules: NotificationRetention = DEFAULT_NOTIFICATION_RETENTION): Notification[] {
  let changed = false;
  const next = list.map((n) => {
    if (n.archivedAt) return n;
    const done = !!n.resolvedAt && minutesBetween(n.resolvedAt, now) >= rules.doneDays * DAY;
    const old = minutesBetween(n.createdAt, now) >= rules.archiveDays * DAY;
    if (!done && !old) return n;
    changed = true;
    return { ...n, archivedAt: now };
  });
  return changed ? next : list;
}
