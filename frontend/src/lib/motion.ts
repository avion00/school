import type { Transition, Variants } from "framer-motion";

/**
 * framer-motion mirror of the motion tokens in styles/theme.css
 * (--duration-fast/normal/slow, --ease-out). framer needs numbers, so they are
 * repeated here once; keep the two in sync.
 */
export const DURATION = { fast: 0.15, normal: 0.25, slow: 0.4 } as const;
export const EASE_OUT = [0.22, 1, 0.36, 1] as const;

/** Distance (px) for fade-up entrances and the hover lift. */
export const DISTANCE = { lift: 2, enter: 12 } as const;
/** Delay between staggered children (seconds). */
export const STAGGER = 0.03;
/** Scale while pressed. */
export const PRESS_SCALE = 0.97;

export const transition: Transition = { duration: DURATION.normal, ease: EASE_OUT };
export const fastTransition: Transition = { duration: DURATION.fast, ease: EASE_OUT };

/** Spring used by sliding indicators (tabs, sidebar active pill). */
export const indicatorSpring: Transition = { type: "spring", stiffness: 500, damping: 38, mass: 0.9 };

/** Parent that staggers its `fadeUp` children. */
export const staggerContainer: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: STAGGER } },
};

export const fadeUp: Variants = {
  hidden: { opacity: 0, y: DISTANCE.enter },
  show: { opacity: 1, y: 0, transition: { duration: DURATION.slow, ease: EASE_OUT } },
};

export const fadeIn: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition },
  exit: { opacity: 0, transition: fastTransition },
};

/** Tab panels: cross-fade with a small slide. */
export const panelSwap: Variants = {
  hidden: { opacity: 0, y: DISTANCE.enter / 2 },
  show: { opacity: 1, y: 0, transition },
  exit: { opacity: 0, y: -DISTANCE.enter / 2, transition: fastTransition },
};

/** Popovers / dropdowns / tooltips: scale + fade from their transform origin. */
export const popIn: Variants = {
  hidden: { opacity: 0, scale: 0.96 },
  show: { opacity: 1, scale: 1, transition: fastTransition },
  exit: { opacity: 0, scale: 0.96, transition: fastTransition },
};

/** Hover lift + press for interactive cards. */
export const liftOnHover = {
  whileHover: { y: -DISTANCE.lift },
  whileTap: { scale: PRESS_SCALE },
  transition: fastTransition,
} as const;

/** Stepper content: slides in from the side of travel (custom = +1 forward, -1 back). */
export const stepSlide: Variants = {
  enter: (dir: number) => ({ opacity: 0, x: dir * DISTANCE.enter * 3 }),
  center: { opacity: 1, x: 0, transition },
  exit: (dir: number) => ({ opacity: 0, x: dir * -DISTANCE.enter * 3, transition: fastTransition }),
};

/** Floating bars (bulk actions, unsaved changes): slide up + fade. */
export const slideUp: Variants = {
  hidden: { opacity: 0, y: DISTANCE.enter * 2 },
  show: { opacity: 1, y: 0, transition },
  exit: { opacity: 0, y: DISTANCE.enter * 2, transition: fastTransition },
};

/** Card flip between faces (rotateY), e.g. ID card front / back. */
export const cardFlip: Variants = {
  hidden: (dir: number) => ({ opacity: 0, rotateY: dir * 90 }),
  show: { opacity: 1, rotateY: 0, transition: { duration: DURATION.slow, ease: EASE_OUT } },
  exit: (dir: number) => ({ opacity: 0, rotateY: dir * -90, transition: fastTransition }),
};

/** Live lists: a new row slides in at the top (check-ins, live staff). */
export const listItemIn: Variants = {
  hidden: { opacity: 0, y: -DISTANCE.enter },
  show: { opacity: 1, y: 0, transition },
  exit: { opacity: 0, transition: fastTransition },
};

/** Applied AI suggestion: brief success state, then it fades and shrinks away. */
export const successCollapse: Variants = {
  show: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 0.98, transition: { duration: DURATION.normal, ease: EASE_OUT } },
};

/** Cells that appear one after another (auto-assign fill, heatmap wave). `custom` = index. */
export const popInStagger: Variants = {
  hidden: { opacity: 0, scale: 0.85 },
  show: (i: number) => ({ opacity: 1, scale: 1, transition: { duration: DURATION.normal, ease: EASE_OUT, delay: Math.min(i, 40) * STAGGER } }),
};

/** One-off highlight overlay (auto-filled field): fades in, then out. */
export const highlightFlash: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: [0, 1, 0], transition: { duration: DURATION.slow * 3, ease: EASE_OUT, times: [0, 0.25, 1] } },
};

/** Live ticker loop length per item (the marquee speed scales with content). */
export const MARQUEE_SECONDS_PER_ITEM = 7;

/** Colour change on a tile: the new colour layer fades in over the old one. */
export const tileColor: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition },
  exit: { opacity: 0, transition: { ...transition, delay: DURATION.normal } },
};

/** An item leaving a list after a decision (approve / resolve): fades and shrinks while `layout` closes the gap. */
export const collapseOut: Variants = {
  show: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 0.96, transition: { duration: DURATION.normal, ease: EASE_OUT } },
};

/* ── Timetable ────────────────────────────────────────────────────────── */

/** A lesson block picked up for dragging: lifts a little. */
export const liftOnPick = { scale: 1.03, y: -DISTANCE.lift } as const;

/** A dropped block settling into its new cell (layout animation). */
export const settleSpring: Transition = { type: "spring", stiffness: 420, damping: 32, mass: 0.8 };

/** A refused drop: a short horizontal shake. */
export const shakeX: Variants = {
  idle: { x: 0 },
  shake: { x: [0, -6, 6, -4, 4, 0], transition: { duration: DURATION.slow, ease: EASE_OUT } },
};

/** One soft pulse to draw the eye (new version chip, a fixed conflict). */
export const pulseOnce: Variants = {
  idle: { scale: 1 },
  pulse: { scale: [1, 1.08, 1], transition: { duration: DURATION.slow, ease: EASE_OUT } },
};

/** Cells filling in after generation: a staggered fade + rise, by index. */
export const fillWave: Variants = {
  hidden: { opacity: 0, y: DISTANCE.lift * 2 },
  show: (i: number = 0) => ({ opacity: 1, y: 0, transition: { ...transition, delay: Math.min(i, 40) * STAGGER * 0.5 } }),
};

/** Communication: funnel / progress bars grow left to right (scaleX from the left edge; custom = index). */
export const growX: Variants = {
  hidden: { scaleX: 0, opacity: 0.4 },
  show: (i: number = 0) => ({ scaleX: 1, opacity: 1, transition: { ...transition, delay: i * 0.06 } }),
};

/** Communication: an AI suggestion box slides in under the editor and fades out when used. */
export const suggestionIn: Variants = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0, transition },
  exit: { opacity: 0, y: -4, transition: fastTransition },
};
