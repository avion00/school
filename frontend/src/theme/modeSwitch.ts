/**
 * Light ↔ dark as one premium motion: the new theme grows out of a circle
 * from where the person clicked until it covers the page (View Transitions
 * API). Browsers without it, and reduced motion, switch in a single frame.
 */
import { applyTheme, resolveMode } from "./applyTheme";
import type { ThemeMode, ThemeSettings } from "./presets";

type ViewTransitionDoc = Document & { startViewTransition?: (update: () => void) => { ready: Promise<void> } };

const DURATION = 650;
const EASING = "cubic-bezier(0.4, 0, 0.2, 1)";

let lastPointer: { x: number; y: number; at: number } | null = null;
if (typeof window !== "undefined") {
  window.addEventListener("pointerdown", (e) => (lastPointer = { x: e.clientX, y: e.clientY, at: Date.now() }), { capture: true, passive: true });
}

/** The click that asked for the change; keyboard use starts from the focused control (or the centre). */
function origin() {
  if (lastPointer && Date.now() - lastPointer.at < 3000) return lastPointer;
  const box = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement.getBoundingClientRect() : null;
  return box ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : { x: window.innerWidth / 2, y: window.innerHeight / 2 };
}

/** Switches to `mode`, then `commit` saves it. */
export function switchMode(current: ThemeSettings, mode: ThemeMode, commit: () => void) {
  const from = resolveMode(current.mode);
  const to = resolveMode(mode);
  const next = { ...current, mode };
  const doc = document as ViewTransitionDoc;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (from === to || reduce || !doc.startViewTransition) {
    if (from !== to) applyTheme(next, { instant: true });
    commit();
    return;
  }

  const { x, y } = origin();
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  const transition = doc.startViewTransition(() => {
    applyTheme(next, { instant: true });
    commit();
  });
  transition.ready
    .then(() =>
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: DURATION, easing: EASING, pseudoElement: "::view-transition-new(root)" },
      ),
    )
    .catch(() => undefined);
}
