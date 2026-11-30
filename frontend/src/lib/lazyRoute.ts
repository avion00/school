/**
 * Route-level code splitting that keeps each page's prop types.
 *
 *   const StudentsPage = lazyNamed(() => import("@/routes/StudentsPage"), "StudentsPage");
 *   const SP = lazyModule(() => import("@/portals/StudentPortal"));  // <SP.StudentDashboardPage />
 *
 * Each page becomes its own chunk, downloaded the first time it is shown, so a
 * parent or student never downloads the admin screens. Render lazy pages inside
 * <Suspense> (the app shell does this around its <Outlet />).
 */
import { lazy, type ComponentType } from "react";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyComponent = ComponentType<any>;

export function lazyNamed<M, K extends keyof M>(load: () => Promise<M>, name: K): M[K] {
  return lazy(() => load().then((m) => ({ default: m[name] as unknown as AnyComponent }))) as unknown as M[K];
}

/** Every exported component of a module, each loaded on first render. The
 *  module itself is fetched once and shared by all of them. */
export function lazyModule<M extends object>(load: () => Promise<M>): M {
  const cache = new Map<PropertyKey, unknown>();
  let pending: Promise<M> | null = null;
  const once = () => (pending ??= load());
  return new Proxy({} as M, {
    get(_, name) {
      if (!cache.has(name)) cache.set(name, lazyNamed(once, name as keyof M));
      return cache.get(name);
    },
  });
}
