/**
 * Mock session: who is signed in on this device. The server holds the real one
 * in an HttpOnly cookie. "Remember me" keeps it in `sms:platform:session` of
 * localStorage; otherwise it lasts until the tab closes. Imports no school data,
 * so start-up can read it before any school store loads.
 */
import { platformKey, readJson, removeKey, writeJson } from "@/lib/tenancy/storage";
import type { SchoolId } from "@/types/tenancy";

export interface MockSession {
  identityId: string;
  scope: "platform" | "school";
  /** The school being worked in (school scope, or a support session). */
  schoolId: SchoolId | null;
  /** The account that signed in (a school user id, or the platform identity). */
  accountId?: string;
  /** Platform scope: the support session this person is inside. */
  supportSessionId?: string;
  remember?: boolean;
  /** When this sign-in began (Danger Zone sign-outs end older ones). */
  startedAt?: string;
}

const KEY = platformKey("session");

function tabStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

function read(): MockSession | null {
  try {
    const raw = tabStorage()?.getItem(KEY);
    if (raw) return JSON.parse(raw) as MockSession;
  } catch {
    /* unreadable: fall back to the remembered one */
  }
  return readJson<MockSession | null>(KEY, null);
}

let session: MockSession | null = read();
let version = 0;
const listeners = new Set<() => void>();

export const getMockSession = () => session;
export const mockSessionVersion = () => version;

export function subscribeMockSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function saveSession(input: MockSession | null) {
  // A new sign-in (another person, scope or school) starts now; switching within one keeps its start.
  const same = input && session && input.identityId === session.identityId && input.scope === session.scope;
  const next = input && !input.startedAt ? { ...input, startedAt: same && session?.startedAt ? session.startedAt : new Date().toISOString() } : input;
  session = next;
  const remembered = next && next.remember !== false;
  if (remembered) writeJson(KEY, next);
  else removeKey(KEY);
  try {
    if (next && !remembered) tabStorage()?.setItem(KEY, JSON.stringify(next));
    else tabStorage()?.removeItem(KEY);
  } catch {
    /* lasts for this page only */
  }
  version++;
  listeners.forEach((l) => l());
}
