/** "What's new": release notes published from Platform Settings, then the app's own list. */
import { useSyncExternalStore } from "react";

import { RELEASES, type Release } from "@/config/releases";
import { opsState, opsVersion, subscribeOps } from "@/services/platform/platformOpsStore";

let cache: { version: number; value: Release[] } | null = null;

export function releases(): Release[] {
  const v = opsVersion();
  if (cache?.version === v) return cache.value;
  const published = opsState()
    .releases.filter((r) => r.published)
    .map((r) => ({ id: r.version, date: r.date, title: r.title, detail: r.detail }));
  const value = [...published.filter((r) => !RELEASES.some((x) => x.id === r.id)), ...RELEASES].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id, undefined, { numeric: true }));
  cache = { version: v, value };
  return value;
}

export function useReleases(): Release[] {
  return useSyncExternalStore(subscribeOps, releases, releases);
}
