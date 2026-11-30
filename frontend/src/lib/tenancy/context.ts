/**
 * Which school the code is working in. There is always exactly one current
 * school partition; `withTenant` changes it for the length of one synchronous
 * call, `switchTenant` changes it for the app.
 *
 * Async code must not assume the school is still the same after an `await` or a
 * timer: capture it first (`bindTenant`, or `const id = currentSchoolId()` and
 * `withTenant(id, …)` afterwards). `mockRequest` already does this.
 */
import type { SchoolId } from "@/types/tenancy";

import { DEFAULT_SCHOOL_ID } from "./ids";

/** A module whose loose variables belong to one school at a time. */
export interface Swapper {
  name: string;
  save: (from: SchoolId) => void;
  load: (to: SchoolId) => void;
}

let current: SchoolId = DEFAULT_SCHOOL_ID;
const swappers: Swapper[] = [];
const switchListeners = new Set<(schoolId: SchoolId) => void>();

export const currentSchoolId = (): SchoolId => current;

export function registerSwapper(swapper: Swapper) {
  swappers.push(swapper);
}

function moveTo(next: SchoolId) {
  if (next === current) return;
  const from = current;
  for (const s of swappers) s.save(from);
  current = next;
  // A loader may register further swappers; those start in the new school already.
  for (const s of swappers.slice()) s.load(next);
}

function assertId(schoolId: SchoolId) {
  if (!schoolId || !schoolId.startsWith("sch_")) throw new Error("No school selected: school data needs a schoolId.");
}

/** Runs `fn` in one school's data, then returns to where we were. Synchronous only. */
export function withTenant<T>(schoolId: SchoolId, fn: () => T): T {
  assertId(schoolId);
  const previous = current;
  moveTo(schoolId);
  try {
    return fn();
  } finally {
    moveTo(previous);
  }
}

/** For async functions: `const here = captureSchool()` before the first await, `here(() => …)` after it. */
export function captureSchool(): <T>(fn: () => T) => T {
  const schoolId = current;
  return (fn) => withTenant(schoolId, fn);
}

/** `fn`, tied to the school that is current now (for timers and promise callbacks). */
export function bindTenant<A extends unknown[], R>(fn: (...args: A) => R, schoolId: SchoolId = current): (...args: A) => R {
  return (...args) => withTenant(schoolId, () => fn(...args));
}

/** The app moves to another school; subscribers (theme, caches, streams) follow. */
export function switchTenant(schoolId: SchoolId) {
  assertId(schoolId);
  if (schoolId === current) return;
  moveTo(schoolId);
  switchListeners.forEach((l) => l(schoolId));
}

export function subscribeTenant(listener: (schoolId: SchoolId) => void): () => void {
  switchListeners.add(listener);
  return () => void switchListeners.delete(listener);
}

/* ── Access ───────────────────────────────────────────────────────────── */

export type TenantOperation = "read" | "write";
type AccessPolicy = (schoolId: SchoolId, operation: TenantOperation) => void;

let policy: AccessPolicy = () => {};

/** The app installs the rule (platform users, support sessions); it throws to refuse. */
export function setAccessPolicy(next: AccessPolicy) {
  policy = next;
}

export const assertTenantAccess = (operation: TenantOperation, schoolId: SchoolId = current) => policy(schoolId, operation);
