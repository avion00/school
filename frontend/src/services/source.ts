import { assertTenantAccess, currentSchoolId, withTenant } from "@/lib/tenancy/context";
import { guardResult } from "@/lib/tenancy/guard";
import { isOnline, OfflineError } from "./connectivity";
import { getMockScenario } from "./mockScenario";

/**
 * Where service data comes from. Mocks are on unless VITE_USE_MOCKS=false.
 * With mocks off, services that have a `real` fetcher call the API; services
 * whose endpoint doesn't exist yet keep using mocks until one is added.
 */
export const USE_MOCKS = import.meta.env.VITE_USE_MOCKS !== "false";

/**
 * Demo sign-in with demo schools (multi-tenancy). `VITE_MOCK_AUTH=false` keeps
 * the server's sign-in over demo data instead, so the screens that read the
 * server work; the tenancy features are then off.
 */
export const MOCK_AUTH = USE_MOCKS && import.meta.env.VITE_MOCK_AUTH !== "false";

/** Demo data answers at once; pick "slow" in the dev panel to see loading states. */
const DELAY = { normal: [0, 0], slow: [2500, 4000] } as const;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function randomDelay([min, max]: readonly [number, number]) {
  return min + Math.random() * (max - min);
}

export class ServiceError extends Error {}

/** The delay services pass explicitly; kept so one module can be slowed while testing. */
export const QUICK_DELAY = [0, 0] as const;

/**
 * Resolves `build()` asynchronously, honoring the dev mock scenario.
 * The school is the one current when the call is made: `build` runs in it even
 * if the app has moved on, and its result is checked for other schools' records.
 */
export async function mockRequest<T>(build: () => T, empty: T, delay: readonly [number, number] = DELAY.normal): Promise<T> {
  const schoolId = currentSchoolId();
  assertTenantAccess("read", schoolId);
  if (!isOnline()) throw new OfflineError();
  const scenario = getMockScenario();
  await wait(randomDelay(scenario === "slow" ? DELAY.slow : delay));
  if (scenario === "error") throw new ServiceError("Simulated network error (dev mock scenario).");
  if (scenario === "empty") return empty;
  return withTenant(schoolId, () => guardResult(build(), schoolId, empty));
}

/**
 * A platform console request: about many schools, so it is not tied to one and
 * its answer is not checked for other schools' ids. The caller checks the
 * person's platform permission inside `build`.
 */
export async function platformRequest<T>(build: () => T, empty: T, delay: readonly [number, number] = DELAY.normal): Promise<T> {
  if (!isOnline()) throw new OfflineError();
  const scenario = getMockScenario();
  await wait(randomDelay(scenario === "slow" ? DELAY.slow : delay));
  if (scenario === "error") throw new ServiceError("Simulated network error (dev mock scenario).");
  if (scenario === "empty") return empty;
  return build();
}

export function isEmptyData(data: unknown): boolean {
  return data === null || data === undefined || (Array.isArray(data) && data.length === 0);
}

/**
 * One adapter point per service:
 *  - mock: builds mock data (used when USE_MOCKS, or when there is no `real` yet)
 *  - real: calls the API and maps the response to the shared types
 *  - empty: what "no data" looks like for this service ([] or null)
 * In development, an empty real response falls back to mock data.
 */
export async function fromSource<T>({ mock, real, empty }: { mock: () => T; real?: () => Promise<T>; empty: T }): Promise<T> {
  if (USE_MOCKS || !real) return mockRequest(mock, empty);
  const data = await real();
  if (import.meta.env.DEV && isEmptyData(data)) return mock();
  return data;
}
