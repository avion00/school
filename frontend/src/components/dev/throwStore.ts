/** Development only: a request for the current page to throw. */
const listeners = new Set<() => void>();
let wanted = false;

export const throwRequested = () => wanted;

export function subscribeThrow(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function requestThrow() {
  wanted = true;
  listeners.forEach((l) => l());
}

export function thrown() {
  // After the failing render: React may render twice before giving up.
  setTimeout(() => (wanted = false), 0);
}
