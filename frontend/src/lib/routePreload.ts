/**
 * Fetches a page's code before the user gets there, so navigation is instant:
 *  - on intent: the pointer, focus or a finger reaches an in-app link
 *  - when idle: the pages in the signed-in user's navigation, one at a time
 * The route table is the app's own <Routes>, so there is no second list to keep.
 */
import { Children, isValidElement, type ReactNode } from "react";
import { createRoutesFromElements, matchRoutes, type RouteObject } from "react-router-dom";

import { preload, type Preloadable } from "./lazyRoute";

let routes: RouteObject[] = [];

/** Called by App with its <Route> tree. */
export function registerRoutes(tree: ReactNode) {
  routes = createRoutesFromElements(tree);
}

/** Collects every lazy component in an element (through guards and wrappers). */
function walk(node: ReactNode, found: Preloadable[]) {
  Children.forEach(node, (child) => {
    if (!isValidElement<{ children?: ReactNode }>(child)) return;
    const type = child.type as unknown as Partial<Preloadable>;
    if (typeof type !== "string" && typeof type?.preload === "function") found.push(type as Preloadable);
    walk(child.props.children, found);
  });
}

export function preloadRoute(to: string): Promise<unknown> {
  const pathname = to.split(/[?#]/)[0];
  if (!pathname.startsWith("/")) return Promise.resolve();
  const found: Preloadable[] = [];
  for (const match of matchRoutes(routes, pathname) ?? []) walk((match.route as { element?: ReactNode }).element, found);
  found.forEach(preload);
  return Promise.allSettled(found.map((c) => c.preload()));
}

/** Preload a link's page as soon as the user shows interest in it. */
export function listenForIntent(): () => void {
  const onIntent = (event: Event) => {
    const link = (event.target as Element | null)?.closest?.("a[href]");
    if (!link || link.getAttribute("target") === "_blank") return;
    const href = link.getAttribute("href");
    if (href) void preloadRoute(href);
  };
  const events = ["pointerover", "focusin", "touchstart"] as const;
  events.forEach((name) => document.addEventListener(name, onIntent, { passive: true }));
  return () => events.forEach((name) => document.removeEventListener(name, onIntent));
}

const whenIdle = (run: () => void) =>
  window.requestIdleCallback ? window.requestIdleCallback(run, { timeout: 2000 }) : window.setTimeout(run, 200);

/** Preloads these pages one after another while the browser is idle. Returns a stop function. */
export function preloadWhenIdle(paths: string[]): () => void {
  if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return () => {};
  let stopped = false;
  const queue = [...paths];
  const next = () => {
    const path = queue.shift();
    if (stopped || path === undefined) return;
    void preloadRoute(path).then(() => whenIdle(next));
  };
  whenIdle(next);
  return () => {
    stopped = true;
  };
}
