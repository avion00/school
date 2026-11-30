/** What a person's list shows: tabs, filters, search and the day groups. */
import { addDays, dayOf } from "./time";
import { CATEGORY_LABEL, type Notification, type NotificationCategory } from "./types";

export const TABS = ["all", "action", "unread", "mentions", "archived"] as const;
export type NotificationTab = (typeof TABS)[number];

export const TAB_LABEL: Record<NotificationTab, string> = { all: "All", action: "Action needed", unread: "Unread", mentions: "Mentions", archived: "Archived" };

export interface NotificationFilter {
  tab?: NotificationTab;
  category?: NotificationCategory | "";
  q?: string;
}

/** In the list now: not waiting for a digest and not snoozed. */
export const isShown = (n: Notification, now: string) => !(n.heldUntil && n.heldUntil > now) && !(n.snoozedUntil && n.snoozedUntil > now);

export const needsAction = (n: Notification) => !n.resolvedAt && (n.priority === "action" || (n.priority === "urgent" && n.actions.length > 0));

function inTab(n: Notification, tab: NotificationTab) {
  if (tab === "archived") return !!n.archivedAt;
  if (n.archivedAt) return false;
  if (tab === "action") return needsAction(n);
  if (tab === "unread") return !n.readAt;
  if (tab === "mentions") return n.mention;
  return true;
}

export function filterNotifications(list: Notification[], { tab = "all", category = "", q = "" }: NotificationFilter, now: string): Notification[] {
  const term = q.trim().toLowerCase();
  return list
    .filter((n) => isShown(n, now) && inTab(n, tab))
    .filter((n) => !category || n.category === category)
    .filter((n) => !term || [n.title, n.detail, n.actor?.name ?? "", CATEGORY_LABEL[n.category]].some((v) => v.toLowerCase().includes(term)))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
}

export function countTabs(list: Notification[], now: string): Record<NotificationTab, number> {
  const shown = list.filter((n) => isShown(n, now));
  return Object.fromEntries(TABS.map((t) => [t, shown.filter((n) => inTab(n, t)).length])) as Record<NotificationTab, number>;
}

export const unreadCount = (list: Notification[], now: string) => list.filter((n) => isShown(n, now) && !n.archivedAt && !n.readAt).length;

export type DayGroup = "Today" | "Yesterday" | "This week" | "Older";

export function dayGroupOf(iso: string, now: string): DayGroup {
  const day = dayOf(iso);
  if (day >= dayOf(now)) return "Today";
  if (day === dayOf(addDays(now, -1))) return "Yesterday";
  return day > dayOf(addDays(now, -7)) ? "This week" : "Older";
}

/** In list order (newest first), under their headings. */
export function groupByDay(list: Notification[], now: string): { group: DayGroup; items: Notification[] }[] {
  const out: { group: DayGroup; items: Notification[] }[] = [];
  for (const n of list) {
    const group = dayGroupOf(n.createdAt, now);
    const last = out[out.length - 1];
    if (last?.group === group) last.items.push(n);
    else out.push({ group, items: [n] });
  }
  return out;
}
