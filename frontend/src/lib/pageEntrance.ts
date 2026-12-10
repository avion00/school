/**
 * The entrance every page plays: the title and its actions settle in, then
 * cards and sections ease up one after another in reading order.
 * Pages don't opt in. <PageEntrance> in the app shell finds the pieces:
 *  - anything marked `data-motion` (PageHeader's parts, every <Card>)
 *  - otherwise the page's own blocks: toolbars, tab bars, bordered panels
 * It runs on the compositor (Web Animations, no style left behind), skips
 * skeletons, and stops once the page has settled, so filtering, paging and
 * refreshes never replay it.
 */

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)"; // soft start, long soft landing
const STEP = 60; // between one piece and the next
const MAX_DELAY = 420; // however many pieces, the last one starts by now
const SETTLED_AFTER = 900;
const GIVE_UP_AFTER = 12_000;

type Kind = "title" | "text" | "actions" | "card" | "block";

const MOTION: Record<Kind, { frames: Keyframe[]; duration: number }> = {
  title: { duration: 700, frames: [{ opacity: 0, translate: "0 10px" }, { opacity: 1, translate: "0 0" }] },
  text: { duration: 650, frames: [{ opacity: 0, translate: "0 8px" }, { opacity: 1, translate: "0 0" }] },
  actions: { duration: 650, frames: [{ opacity: 0, translate: "12px 0" }, { opacity: 1, translate: "0 0" }] },
  card: { duration: 750, frames: [{ opacity: 0, translate: "0 16px" }, { opacity: 1, translate: "0 0" }] },
  block: { duration: 700, frames: [{ opacity: 0, translate: "0 12px" }, { opacity: 1, translate: "0 0" }] },
};

/** Loading placeholders fade in on their own; nested entrances look after themselves. */
const SKIP = "[aria-busy='true'], [data-motion-scope], .sr-only, [hidden], script, style";

/** A section showing its loading placeholder (AsyncContent). */
const LOADING = ".skeleton-delay";

/** How long pieces wait for a loading section above them before going ahead anyway. */
const HOLD_LIMIT = 400;

/** A box with a border, fill or shadow moves as one piece, not part by part. */
function hasSurface(el: HTMLElement) {
  const s = getComputedStyle(el);
  return parseFloat(s.borderTopWidth) > 0 || s.boxShadow !== "none" || !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(s.backgroundColor);
}

function isWrapper(el: HTMLElement) {
  if (!el.children.length) return false;
  const stacks = el.children.length === 1 || /(^|\s)(grid|space-y-\S+)(\s|$)/.test(el.getAttribute("class") ?? "");
  return stacks && !hasSurface(el);
}

interface Pass {
  seen: WeakSet<Element>;
  found: HTMLElement[];
  /** Pieces below a section that is still loading: they wait for it. */
  held: HTMLElement[];
  /** Whether loading sections still hold back what comes after them. */
  holding: boolean;
  blocked: boolean;
  /** Whether an element was kept hidden by an earlier pass. */
  wasHeld: (el: HTMLElement) => boolean;
}

function collect(el: Element, pass: Pass) {
  if (!(el instanceof HTMLElement) || pass.seen.has(el)) return;
  // A section still loading: it and what follows wait, so data that lands
  // quickly never flashes a placeholder and the page reveals top to bottom.
  if (el.matches(LOADING)) {
    if (pass.holding) {
      pass.blocked = true;
      pass.held.push(el);
    } else if (pass.wasHeld(el)) {
      // Still loading after the wait: the placeholder takes its entrance.
      pass.seen.add(el);
      pass.found.push(el);
    }
    return;
  }
  if (el.matches(SKIP)) return;
  const marked = el.dataset.motion !== undefined;
  if (!marked && (el.querySelector("[data-motion]") || isWrapper(el))) {
    for (const child of el.children) collect(child, pass);
    return;
  }
  if (!el.offsetHeight) return; // empty for now: look again when it changes
  if (el.querySelector(".bg-shimmer") && !el.textContent?.trim()) return;
  const { top } = el.getBoundingClientRect();
  const visible = top < window.innerHeight && getComputedStyle(el).position !== "fixed";
  if (pass.blocked) {
    if (visible) pass.held.push(el);
    return;
  }
  pass.seen.add(el);
  if (visible) pass.found.push(el);
}

/** Plays the entrance for what is in `root`, and for what arrives just after. Returns a cleanup. */
export function playPageEntrance(root: HTMLElement): () => void {
  if (!root.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};
  const seen = new WeakSet<Element>();
  const running: Animation[] = [];
  let nextSlot = 0;
  let settle = 0;

  const holds = new Map<HTMLElement, Animation>();
  const holdUntil = performance.now() + HOLD_LIMIT;
  const releaseHolds = () => {
    holds.forEach((a) => a.cancel());
    holds.clear();
  };

  const pass = () => {
    const state: Pass = { seen, found: [], held: [], holding: performance.now() < holdUntil, blocked: false, wasHeld: (el) => holds.has(el) };
    for (const child of root.children) collect(child, state);
    // Kept invisible (not yet animated) until the section above them has loaded.
    for (const el of state.held) {
      if (!holds.has(el)) holds.set(el, el.animate([{ opacity: 0 }, { opacity: 0 }], { duration: HOLD_LIMIT * 2, fill: "forwards" }));
    }
    const { found } = state;
    if (!found.length) {
      if (!state.holding) releaseHolds();
      return;
    }
    const now = performance.now();
    const wait = Math.max(0, nextSlot - now);
    found.forEach((el, i) => {
      const kind = el.dataset.motion;
      const { frames, duration } = MOTION[kind && kind in MOTION ? (kind as Kind) : "block"];
      running.push(el.animate(frames, { duration, easing: EASE, delay: Math.min(wait + i * STEP, MAX_DELAY), fill: "backwards" }));
      holds.get(el)?.cancel();
      holds.delete(el);
    });
    nextSlot = now + Math.min(wait + found.length * STEP, MAX_DELAY);
    if (!state.holding) releaseHolds();
  };

  // Data often lands a few milliseconds after the page: it takes its turn too.
  const observer = new MutationObserver(() => {
    pass();
    waitForQuiet();
  });
  const stop = () => {
    observer.disconnect();
    releaseHolds();
    window.clearTimeout(holdEnd);
    window.clearTimeout(settle);
    window.clearTimeout(limit);
    window.removeEventListener("pointerdown", stop, true);
    window.removeEventListener("keydown", stop, true);
  };
  const waitForQuiet = () => {
    window.clearTimeout(settle);
    // Still showing placeholders: the real content hasn't had its entrance yet.
    settle = window.setTimeout(() => !root.querySelector(".bg-shimmer") && stop(), SETTLED_AFTER);
  };
  const limit = window.setTimeout(stop, GIVE_UP_AFTER);
  // Still loading after the limit: what waited goes ahead (the placeholder is showing by then).
  const holdEnd = window.setTimeout(pass, HOLD_LIMIT);

  pass();
  observer.observe(root, { childList: true, subtree: true });
  waitForQuiet();
  // Once someone is using the page, nothing should move on its own.
  window.addEventListener("pointerdown", stop, true);
  window.addEventListener("keydown", stop, true);

  return () => {
    stop();
    running.forEach((a) => a.cancel());
  };
}
