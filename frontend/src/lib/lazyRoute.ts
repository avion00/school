/**
 * Route-level code splitting that keeps each page's prop types.
 *
 *   const StudentsPage = lazyNamed(() => import("@/routes/StudentsPage"), "StudentsPage");
 *   const SP = lazyModule(() => import("@/portals/StudentPortal"));  // <SP.StudentDashboardPage />
 *
 * Each page becomes its own chunk, so a parent or student never downloads the
 * admin screens. Chunks are normally fetched before they are needed (see
 * lib/routePreload); once fetched, a page renders without suspending at all.
 * Render lazy pages inside <Suspense> (the app shell does this around its
 * <Outlet />). While a navigation waits for a chunk, React keeps the previous
 * page on screen and <TopProgress> shows that something is happening.
 */
import { createElement, lazy, useState, type ComponentType } from "react";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyComponent = ComponentType<any>;

/* -- Chunks the screen is waiting for (drives the top progress bar) -- */

let waiting = 0;
const listeners = new Set<() => void>();

/** Told after the current render: a chunk is first asked for while React renders. */
const emit = () => queueMicrotask(() => listeners.forEach((l) => l()));

export const chunksWaiting = () => waiting > 0;

export function subscribeChunks(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/* -- Loaders -- */

export type Preloadable = { preload: () => Promise<unknown> };

export function lazyNamed<M, K extends keyof M>(load: () => Promise<M>, name: K): M[K] & Preloadable {
  let loaded: AnyComponent | null = null;
  let pending: Promise<AnyComponent> | null = null;

  const preload = () =>
    (pending ??= load().then(
      (m) => (loaded = m[name] as unknown as AnyComponent),
      (error: unknown) => {
        pending = null; // a failed download may be tried again
        throw error;
      },
    ));

  const Deferred = lazy(() => {
    waiting++;
    emit();
    return preload()
      .then((component) => ({ default: component }))
      .finally(() => {
        waiting--;
        emit();
      });
  });

  function Page(props: Record<string, unknown>) {
    // Fixed for the life of this mount, so a finished preload never remounts the page.
    const [Component] = useState<AnyComponent>(() => loaded ?? Deferred);
    return createElement(Component, props);
  }

  return Object.assign(Page, { preload }) as unknown as M[K] & Preloadable;
}

/** Every exported component of a module, each loaded on first render. The
 *  module itself is fetched once and shared by all of them. */
export function lazyModule<M extends object>(load: () => Promise<M>): M {
  const cache = new Map<PropertyKey, unknown>();
  let pending: Promise<M> | null = null;
  const once = () =>
    (pending ??= load().catch((error: unknown) => {
      pending = null;
      throw error;
    }));
  return new Proxy({} as M, {
    get(_, name) {
      if (!cache.has(name)) cache.set(name, lazyNamed(once, name as keyof M));
      return cache.get(name);
    },
  });
}

/** Fetch a chunk ahead of time. A failure is left for the real visit to report. */
export function preload(component: unknown) {
  void (component as Partial<Preloadable> | undefined)?.preload?.().catch(() => {});
}
