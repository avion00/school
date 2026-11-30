/** Development switches kept on this device. */
import { platformKey, readKey, writeKey } from "@/lib/tenancy/storage";

const BADGE = platformKey("dev-tenant-badge");
const listeners = new Set<() => void>();
let badge = readKey(BADGE) === "on";

export const getTenantBadge = () => badge;
export function setTenantBadge(on: boolean) {
  badge = on;
  writeKey(BADGE, on ? "on" : "off");
  listeners.forEach((l) => l());
}
export function subscribeTenantBadge(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
