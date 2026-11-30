/**
 * The demo's session timeout. A real server answers 401 and the sign-in page
 * takes over; here the open forms are saved first and the person signs in again
 * on the "session expired" page.
 */
import { saveDrafts } from "@/lib/drafts";
import { accessNow, currentSubject } from "@/services/accessSession";
import { auditService } from "@/services/auditService";

const KEY = "schoolos-session-expired";

export interface ExpiredSession {
  userId: string;
  returnTo: string;
  at: string;
  drafts: number;
}

const listeners = new Set<() => void>();
let state: ExpiredSession | null = read();

function read(): ExpiredSession | null {
  try {
    return JSON.parse(window.sessionStorage.getItem(KEY) ?? "null") as ExpiredSession | null;
  } catch {
    return null;
  }
}

function set(next: ExpiredSession | null) {
  state = next;
  try {
    if (next) window.sessionStorage.setItem(KEY, JSON.stringify(next));
    else window.sessionStorage.removeItem(KEY);
  } catch {
    /* Lasts for this page only. */
  }
  listeners.forEach((l) => l());
}

export const expiredSession = () => state;

export function subscribeExpiry(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Ends the session now: unsaved forms are kept first. */
export function expireSession(returnTo: string) {
  const user = currentSubject();
  const drafts = saveDrafts(user.id);
  auditService.record({ module: "security", area: "sessions", action: "signed-out", kind: "sign-out", item: `${user.name} was signed out: session expired`, targets: [user.id], at: accessNow() });
  set({ userId: user.id, returnTo, at: accessNow(), drafts });
}

export function resumeSession() {
  const user = currentSubject();
  auditService.record({ module: "security", area: "sessions", action: "signed-in", kind: "sign-in", item: `${user.name} signed in again`, targets: [user.id] });
  set(null);
}
