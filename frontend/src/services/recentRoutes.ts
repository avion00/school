/** The last few pages this person opened (for the 404 page, search and help). */
import { tenantKey } from "@/lib/tenancy/storage";

export interface RecentRoute {
  path: string;
  name: string;
}

const KEEP = 5;

const keyFor = (userId: string) => tenantKey(`recent-pages:${userId}`);

export function recentRoutes(userId: string): RecentRoute[] {
  try {
    return JSON.parse(window.localStorage.getItem(keyFor(userId)) ?? "[]") as RecentRoute[];
  } catch {
    return [];
  }
}

export function rememberRoute(userId: string, route: RecentRoute) {
  try {
    const next = [route, ...recentRoutes(userId).filter((r) => r.path !== route.path)].slice(0, KEEP);
    window.localStorage.setItem(keyFor(userId), JSON.stringify(next));
  } catch {
    /* Storage unavailable: nothing is remembered. */
  }
}
