import { tenantKey } from "@/lib/tenancy/storage";
/**
 * Unsaved changes that survive being signed out: forms register what they hold,
 * it is saved when the session ends, and handed back after signing in again.
 */
const store = () => tenantKey("drafts");

interface Registered {
  snapshot: () => unknown;
}

const live = new Map<string, Registered>();

export function registerDraft(key: string, form: Registered): () => void {
  live.set(key, form);
  return () => {
    if (live.get(key) === form) live.delete(key);
  };
}

function read(): Record<string, unknown> {
  try {
    return JSON.parse(window.sessionStorage.getItem(store()) ?? "{}") as Record<string, unknown>;
  } catch {
    return {};
  }
}

function write(all: Record<string, unknown>) {
  try {
    window.sessionStorage.setItem(store(), JSON.stringify(all));
  } catch {
    /* Nothing can be kept in this browser. */
  }
}

/** Keeps every open form's unsaved values. Returns how many were saved. */
export function saveDrafts(owner: string): number {
  const all = read();
  let saved = 0;
  for (const [key, form] of live) {
    const value = form.snapshot();
    if (value === undefined || value === null) continue;
    all[`${owner}:${key}`] = value;
    saved++;
  }
  write(all);
  return saved;
}

/** The saved values for a form, once (only for the person who typed them). */
export function takeDraft<T>(owner: string, key: string): T | null {
  const all = read();
  const full = `${owner}:${key}`;
  if (!(full in all)) return null;
  const value = all[full] as T;
  delete all[full];
  write(all);
  return value;
}

export const hasDraft = (owner: string, key: string) => `${owner}:${key}` in read();
