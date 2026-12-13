/** Development: what the mock gateways answer (dev panel › Payments). Kept on this device. */
import { platformKey, readKey, writeKey } from "@/lib/tenancy/storage";

import type { GatewayStatus } from "./gateway";

const KEY = platformKey("dev-gateway-outcome");
const listeners = new Set<() => void>();
const read = (): GatewayStatus => {
  const v = readKey(KEY);
  return v === "failed" || v === "pending" ? v : "succeeded";
};
let outcome = read();

export const getGatewayOutcome = () => outcome;
export function setGatewayOutcome(next: GatewayStatus) {
  outcome = next;
  writeKey(KEY, next);
  listeners.forEach((l) => l());
}
export function subscribeGatewayOutcome(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
