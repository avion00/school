/**
 * How the app talks to school services.
 *
 * `scopedService` wraps a service object once: every call is checked against
 * the access policy as a read or a write (anything not recognised as a read is
 * a write, so a read-only support session fails closed), and a write carrying
 * another school's record is refused.
 *
 * `getTenantClient(schoolId)` runs calls in a named school.
 */
import { assertTenantAccess, currentSchoolId, withTenant, type TenantOperation } from "@/lib/tenancy/context";
import { findForeign, TenantLeakError } from "@/lib/tenancy/guard";
import type { SchoolId } from "@/types/tenancy";

const READ_PREFIX = /^(get|list|search|preview|validate|export|check|subscribe|verify|compare|suggest|build|describe)|^(is|has|can|may|count)[A-Z]/;

const READ_NAMES = new Set([
  "today", "clock", "version", "byId", "latestFor", "mine", "users", "nextSequence", "kpis", "yearView", "autoEffects", "impact", "effects", "upcoming",
  "unsignedConsent", "ics", "counts", "thread", "teachers", "me", "recent", "results", "lastCheck", "draftProblems", "gradingProblems", "paperMoveRule",
  "dragContext", "draftChangeCount", "draftClassCount", "lessonsUsingSlot", "defaultSetups", "defaultSetters", "closedDays", "ask", "recordExport",
  "recordDownload", "generateReport", "starters", "query", "refresh",
]);

export const operationOf = (method: string, alsoReads: readonly string[] = []): TenantOperation =>
  READ_PREFIX.test(method) || READ_NAMES.has(method) || alsoReads.includes(method) ? "read" : "write";

type AnyFn = (...args: never[]) => unknown;

/** Told about every write that is let through (the platform layer audits support writes). */
let writeObserver: (method: string) => void = () => {};
export function setWriteObserver(observer: (method: string) => void) {
  writeObserver = observer;
}

/** `alsoReads`: methods of this service that only read, despite their names. */
export function scopedService<T extends object>(service: T, alsoReads: readonly string[] = []): T {
  return Object.fromEntries(
    Object.entries(service).map(([name, value]) => {
      if (typeof value !== "function") return [name, value];
      const operation = operationOf(name, alsoReads);
      const call = (...args: unknown[]) => {
        try {
          const school = currentSchoolId();
          assertTenantAccess(operation, school);
          if (operation === "write") {
            const foreign = findForeign(args, school);
            if (foreign) throw new TenantLeakError(school, foreign, "write");
            writeObserver(name);
          }
        } catch (error) {
          return Promise.reject(error);
        }
        return (value as (...a: unknown[]) => unknown).apply(service, args);
      };
      return [name, call as AnyFn];
    }),
  ) as T;
}

export interface TenantClient {
  schoolId: SchoolId;
  /** Runs `fn` in this school. Service calls started inside stay in this school. */
  run: <T>(fn: () => T) => T;
  /** The service with every call made in this school. */
  use: <S extends object>(service: S) => S;
}

export function getTenantClient(schoolId: SchoolId): TenantClient {
  const run = <T>(fn: () => T) => withTenant(schoolId, fn);
  return {
    schoolId,
    run,
    use: <S extends object>(service: S) =>
      Object.fromEntries(
        Object.entries(service).map(([name, value]) => [name, typeof value === "function" ? (...args: unknown[]) => run(() => (value as (...a: unknown[]) => unknown).apply(service, args)) : value]),
      ) as S,
  };
}
