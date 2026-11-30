/**
 * Are we online? The browser says so, unless a request just failed for lack of a
 * network, or development has switched the connection off.
 */
const FORCED = "schoolos-offline";

const listeners = new Set<() => void>();
let forced = readForced();
let failed = false;

function readForced() {
  try {
    return window.sessionStorage.getItem(FORCED) === "1";
  } catch {
    return false;
  }
}

const emit = () => listeners.forEach((l) => l());

export const isOnline = () => !forced && !failed && (typeof navigator === "undefined" || navigator.onLine !== false);

export function subscribeConnectivity(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** A request failed for lack of a network (or one got through again). */
export function reportNetwork(ok: boolean) {
  if (failed === !ok) return;
  failed = !ok;
  emit();
}

/** Development: behave as if the network were gone. */
export function setForcedOffline(on: boolean) {
  forced = on;
  try {
    if (on) window.sessionStorage.setItem(FORCED, "1");
    else window.sessionStorage.removeItem(FORCED);
  } catch {
    /* Lasts for this page only. */
  }
  emit();
}

export const isForcedOffline = () => forced;

if (typeof window !== "undefined") {
  window.addEventListener("online", () => {
    failed = false;
    emit();
  });
  window.addEventListener("offline", emit);
}

export class OfflineError extends Error {
  constructor() {
    super("You're offline. This will work again when the connection is back.");
    this.name = "OfflineError";
  }
}
