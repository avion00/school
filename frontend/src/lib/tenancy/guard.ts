/**
 * Defence in depth against cross-school leaks. The backend must enforce
 * isolation itself; this catches mistakes in the app.
 */
import type { SchoolId, TenantScoped } from "@/types/tenancy";

export class TenantLeakError extends Error {
  constructor(expected: SchoolId, found: SchoolId, what = "record") {
    super(`Cross-school data leak: a ${what} of ${found} reached ${expected}.`);
    this.name = "TenantLeakError";
  }
}

/** Throws unless the entity belongs to the school. */
export function assertSameTenant(entity: Partial<TenantScoped> | null | undefined, schoolId: SchoolId, what?: string) {
  if (entity?.schoolId && entity.schoolId !== schoolId) throw new TenantLeakError(schoolId, entity.schoolId, what);
}

/** Records the school on new or seeded rows (before they are frozen). */
export function stampTenant<T extends object>(rows: Iterable<T>, schoolId: SchoolId): void {
  for (const row of rows) if (!Object.isFrozen(row)) (row as Partial<TenantScoped>).schoolId = schoolId;
}

export const stamped = <T extends object>(row: T, schoolId: SchoolId): T & TenantScoped => ({ ...row, schoolId });

const MAX_DEPTH = 6;

const isPlain = (v: object) => {
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
};

/** The first foreign school id found in a value, or null. */
export function findForeign(value: unknown, schoolId: SchoolId, depth = 0, seen = new Set<object>()): SchoolId | null {
  if (!value || typeof value !== "object" || depth > MAX_DEPTH || seen.has(value)) return null;
  seen.add(value);
  if (Array.isArray(value) || value instanceof Set) {
    for (const item of value) {
      const found = findForeign(item, schoolId, depth + 1, seen);
      if (found) return found;
    }
    return null;
  }
  if (value instanceof Map) return findForeign([...value.values()], schoolId, depth, seen);
  if (!isPlain(value)) return null;
  const own = (value as Partial<TenantScoped>).schoolId;
  if (typeof own === "string" && own !== schoolId) return own;
  for (const child of Object.values(value)) {
    const found = findForeign(child, schoolId, depth + 1, seen);
    if (found) return found;
  }
  return null;
}

/** A copy without the foreign rows (only copies what it has to change). */
function filtered<T>(value: T, schoolId: SchoolId, empty: T, depth = 0): T {
  if (!value || typeof value !== "object" || depth > MAX_DEPTH) return value;
  if (Array.isArray(value)) return value.filter((v) => !isForeign(v, schoolId)).map((v) => filtered(v, schoolId, v, depth + 1)) as T;
  if (!isPlain(value)) return value;
  if (isForeign(value, schoolId)) return empty;
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, filtered(v, schoolId, null, depth + 1)])) as T;
}

const isForeign = (v: unknown, schoolId: SchoolId) => {
  const own = v && typeof v === "object" ? (v as Partial<TenantScoped>).schoolId : undefined;
  return typeof own === "string" && own !== schoolId;
};

export interface GuardOptions {
  /** Throw (development) or filter and log (production). */
  strict?: boolean;
  log?: (message: string) => void;
}

/** Checks a service result before it reaches the UI. */
export function guardResult<T>(result: T, schoolId: SchoolId, empty: T, options: GuardOptions = {}): T {
  const found = findForeign(result, schoolId);
  if (!found) return result;
  const error = new TenantLeakError(schoolId, found);
  if (options.strict ?? import.meta.env.DEV) throw error;
  (options.log ?? ((m: string) => console.error(m)))(error.message);
  return filtered(result, schoolId, empty);
}
