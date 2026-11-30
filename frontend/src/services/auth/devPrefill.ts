/** Development only: the dev panel hands the sign-in page an account to use. */
export interface Prefill {
  identifier: string;
  password: string;
}

let pending: Prefill | null = null;
const listeners = new Set<() => void>();

export function setPrefill(next: Prefill) {
  pending = next;
  listeners.forEach((l) => l());
}

/** The waiting account, once. */
export function takePrefill(): Prefill | null {
  const next = pending;
  pending = null;
  return next;
}

export function subscribePrefill(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
