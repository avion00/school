/**
 * React's view of the notification store. The store (and the module data it is
 * seeded from) loads on demand, and only the components that read it redraw
 * when something arrives.
 */
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";

import type { NotificationFilter, NotificationTab } from "@/lib/notifications/view";
import type { Notification } from "@/lib/notifications/types";
import { currentSchoolId, withTenant } from "@/lib/tenancy/context";
import { USE_MOCKS } from "@/services/source";

export type NotificationService = typeof import("@/services/notificationService").notificationService;

/** Schools whose notification history is in place. */
const loaded = new Map<string, NotificationService>();

export async function loadNotifications(): Promise<NotificationService> {
  const school = currentSchoolId();
  const m = await import("@/services/notificationService");
  await withTenant(school, () => m.notificationService.ready());
  loaded.set(school, m.notificationService);
  return m.notificationService;
}

/** The service once it is ready (null while loading, and with a real server). */
export function useNotificationService(): NotificationService | null {
  const [service, setService] = useState(() => loaded.get(currentSchoolId()) ?? null);
  useEffect(() => {
    if (!USE_MOCKS || service) return;
    let alive = true;
    // Seeding reads several modules: wait for the page to finish drawing first.
    const start = () => void loadNotifications().then((s) => alive && setService(() => s));
    const idle = window.requestIdleCallback?.(start, { timeout: 1500 }) ?? window.setTimeout(start, 300);
    return () => {
      alive = false;
      if (window.cancelIdleCallback) window.cancelIdleCallback(idle);
      else window.clearTimeout(idle);
    };
  }, [service]);
  return service;
}

/** A value read from the store, recalculated when it changes or `key` does. */
export function useNotificationData<T>(select: (service: NotificationService) => T, empty: T, key = ""): { data: T; ready: boolean; service: NotificationService | null } {
  const service = useNotificationService();
  const subscribe = useCallback((listener: () => void) => service?.subscribe(listener) ?? (() => undefined), [service]);
  const version = useSyncExternalStore(subscribe, () => service?.version() ?? -1);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `version` and `key` stand for the store and the selector
  const data = useMemo(() => (service ? select(service) : empty), [service, version, key]);
  return { data, ready: !!service, service };
}

export const useUnreadNotifications = () => useNotificationData((s) => s.unread(), 0).data;

const NONE: Notification[] = [];

export const useNotificationList = (filter: NotificationFilter) => useNotificationData((s) => s.list(filter), NONE, JSON.stringify(filter));

const NO_COUNTS: Record<NotificationTab, number> = { all: 0, action: 0, unread: 0, mentions: 0, archived: 0 };

export const useNotificationCounts = () => useNotificationData((s) => s.counts(), NO_COUNTS).data;
