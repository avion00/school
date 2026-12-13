/**
 * The sign-in page's brand scene: school life, not software. A lesson in
 * progress fills an organic shape that slowly changes form; round photos of
 * students at a microscope and doing a flask practical float in front of it,
 * with soft bubbles behind and two small cards of what the school sees that
 * day. Every layer sits at its own depth, so the scene turns toward the
 * pointer in 3D (spring-smoothed) and assembles itself on load. Reduced
 * motion: a still scene. Colours come from theme tokens only.
 *
 * Photos: Pexels (free licence), stored in /public/auth —
 * lesson: Pexels 18506736, practical: Tima Miroshnichenko (5427867),
 * experiment: MART PRODUCTION (8472001).
 */
import { useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { motion, useReducedMotion, useTransform, type MotionValue } from "framer-motion";
import { CalendarCheck2, Check, FlaskConical } from "lucide-react";

import { BreathingPath } from "@/components/auth/BreathingPath";
import { EASE_OUT } from "@/lib/motion";
import { cn } from "@/lib/utils";

type Tilt = { x: MotionValue<number>; y: MotionValue<number> };

/** Two forms of the lesson's shape (same commands, so one can turn into the other). */
const BLOB = [
  "M0.42,0.03 C0.62,0.00 0.86,0.06 0.95,0.27 C1.00,0.42 0.96,0.58 0.88,0.72 C0.78,0.90 0.58,1.00 0.38,0.97 C0.17,0.94 0.02,0.78 0.01,0.55 C0.00,0.32 0.15,0.09 0.42,0.03 Z",
  "M0.47,0.02 C0.68,0.01 0.90,0.12 0.97,0.34 C1.00,0.50 0.93,0.64 0.84,0.77 C0.73,0.92 0.55,0.99 0.36,0.95 C0.15,0.91 0.01,0.74 0.03,0.50 C0.05,0.28 0.22,0.05 0.47,0.02 Z",
] as const;

/** Soft bubbles behind and around the photos, as in a sketchbook page. */
const BUBBLES = [
  { at: "left-[1%] top-[4%] w-[13%]", depth: -40, tone: "bg-primary-foreground/[0.08]", bob: 10 },
  { at: "left-[46%] -top-[3%] w-[6%]", depth: 20, tone: "bg-primary-foreground/[0.14]", bob: 6 },
  { at: "right-[1%] top-[62%] w-[7%]", depth: -20, tone: "bg-primary-foreground/[0.10]", bob: 8 },
  { at: "left-[38%] bottom-[1%] w-[10%]", depth: -50, tone: "bg-primary-foreground/[0.07]", bob: 12 },
  { at: "right-[44%] bottom-[2%] w-[3.5%]", depth: 70, tone: "bg-primary-foreground/25", bob: 5 },
] as const;

/** The size the scene is designed at; it is scaled down as a whole to fit. */
const DESIGN_WIDTH = "w-[36rem]";

/** The largest scale (at most 1) at which `inner` fits inside `outer`. */
function useFitScale(outer: RefObject<HTMLElement>, inner: RefObject<HTMLElement>) {
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i) return;
    const fit = () => setScale(Math.min(1, o.clientWidth / i.offsetWidth, o.clientHeight / i.offsetHeight));
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(o);
    observer.observe(i);
    return () => observer.disconnect();
  }, [outer, inner]);
  return scale;
}

const card = "rounded-tile bg-surface/95 text-fg shadow-pop ring-1 ring-border/60 backdrop-blur-md";

/**
 * One layer of the scene: placed at `depth` (px toward the viewer), drifting
 * with the pointer in proportion, entering after `delay`, then bobbing gently.
 */
function Layer({
  tilt,
  depth,
  delay,
  enter = "pop",
  bob = 0,
  className,
  children,
}: {
  tilt: Tilt;
  depth: number;
  delay: number;
  enter?: "pop" | "rise";
  bob?: number;
  className?: string;
  children: ReactNode;
}) {
  const reduce = useReducedMotion();
  const x = useTransform(tilt.x, (v) => v * depth * 0.45);
  const y = useTransform(tilt.y, (v) => v * depth * 0.45);
  const from = enter === "pop" ? { opacity: 0, scale: 0.7 } : { opacity: 0, y: 18 };
  const settle = enter === "pop" ? { type: "spring" as const, stiffness: 110, damping: 15, delay } : { duration: 0.8, ease: EASE_OUT, delay };
  return (
    <motion.div className={cn("absolute", className)} style={{ x, y, z: depth }}>
      <motion.div initial={reduce ? false : from} animate={{ opacity: 1, scale: 1, y: 0 }} transition={settle}>
        <motion.div
          animate={reduce || !bob ? undefined : { y: [0, -bob, 0] }}
          transition={{ duration: 6 + bob * 0.25, repeat: Infinity, ease: "easeInOut", delay: delay + 0.8 }}
        >
          {children}
        </motion.div>
      </motion.div>
    </motion.div>
  );
}

/** The lesson photo inside the changing shape, with two paler copies of the shape behind it. */
function LessonBlob({ tilt }: { tilt: Tilt }) {
  const reduce = useReducedMotion();
  const clipId = `lesson-${useId().replace(/:/g, "")}`;
  // The photo moves a little against the frame, like looking through a window.
  const px = useTransform(tilt.x, (v) => v * -18);
  const py = useTransform(tilt.y, (v) => v * -14);
  const clip = { clipPath: `url(#${clipId})` };

  return (
    <>
      <svg aria-hidden width="0" height="0" className="absolute">
        <defs>
          <clipPath id={clipId} clipPathUnits="objectBoundingBox">
            <BreathingPath forms={BLOB} duration={16} />
          </clipPath>
        </defs>
      </svg>

      <motion.div
        className="absolute inset-[4%_10%_8%_6%]"
        style={{ z: -60, transformStyle: "preserve-3d" }}
        initial={reduce ? false : { opacity: 0, scale: 0.86 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 1.1, ease: EASE_OUT, delay: 0.2 }}
      >
        <div className="absolute -inset-[9%] bg-primary-foreground/[0.05]" style={clip} />
        <div className="absolute -inset-[4%] bg-primary-foreground/10" style={clip} />
      </motion.div>

      <motion.div
        className="absolute inset-[4%_10%_8%_6%]"
        initial={reduce ? false : { opacity: 0, scale: 0.9, filter: "blur(8px)" }}
        animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
        transition={{ duration: 1.1, ease: EASE_OUT, delay: 0.3 }}
      >
        {/* Shadow on the panel below the shape */}
        <div className="absolute inset-x-[12%] -bottom-[4%] h-[14%] rounded-[50%] bg-black/30 blur-2xl" />
        <div className="absolute inset-0 overflow-hidden bg-primary-mid/40" style={clip}>
          <motion.img
            src="/auth/lesson.webp"
            alt=""
            decoding="async"
            draggable={false}
            className="absolute inset-[-6%] h-[112%] w-[112%] max-w-none object-cover object-[12%_50%]"
            style={{ x: px, y: py }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-primary-dark/55 via-primary-dark/0 to-primary-dark/10" />
        </div>
      </motion.div>
    </>
  );
}

/** A round photo with a surface-coloured rim. */
function RoundPhoto({ src, className, position = "50% 50%" }: { src: string; className?: string; position?: string }) {
  return (
    <div className={cn("aspect-square overflow-hidden rounded-pill bg-primary-mid/40 shadow-pop ring-[0.375rem] ring-surface", className)}>
      <img src={src} alt="" decoding="async" draggable={false} className="h-full w-full object-cover" style={{ objectPosition: position }} />
    </div>
  );
}

export function AuthScene({ tilt }: { tilt: Tilt }) {
  const reduce = useReducedMotion();
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const scale = useFitScale(outer, inner);
  const rotateY = useTransform(tilt.x, (v) => v * 12);
  const rotateX = useTransform(tilt.y, (v) => v * -10);

  return (
    <div ref={outer} aria-hidden className="pointer-events-none absolute inset-0 select-none">
      <div
        ref={inner}
        className={cn("absolute left-1/2 top-1/2 aspect-[1/0.95]", DESIGN_WIDTH)}
        style={{ perspective: 1400, transform: `translate(-50%, -50%) scale(${scale})` }}
      >
        {/* Assemble from a tipped angle, then follow the pointer */}
        <motion.div
          className="absolute inset-0"
          style={{ transformStyle: "preserve-3d" }}
          initial={reduce ? false : { rotateX: 22, rotateY: -18, y: 50, opacity: 0 }}
          animate={{ rotateX: 0, rotateY: 0, y: 0, opacity: 1 }}
          transition={{ type: "spring", stiffness: 40, damping: 15, mass: 1.1, delay: 0.1 }}
        >
          <motion.div className="absolute inset-0" style={{ rotateX, rotateY, transformStyle: "preserve-3d" }}>
            {BUBBLES.map((b, i) => (
              <Layer key={i} tilt={tilt} depth={b.depth} delay={0.35 + i * 0.08} bob={b.bob} className={b.at}>
                <span className={cn("block aspect-square w-full rounded-pill", b.tone)} />
              </Layer>
            ))}

            <LessonBlob tilt={tilt} />

            {/* On the lesson photo */}
            <Layer tilt={tilt} depth={40} delay={1.25} enter="rise" className="left-[16%] top-[12%]">
              <span className="inline-flex items-center gap-2 whitespace-nowrap rounded-pill bg-primary-dark/60 px-3 py-1.5 text-xs font-medium text-primary-foreground ring-1 ring-primary-foreground/20 backdrop-blur-md">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inset-0 rounded-pill bg-success motion-safe:animate-ping" />
                  <span className="relative h-2 w-2 rounded-pill bg-success" />
                </span>
                Class 7 · Mathematics
              </span>
            </Layer>

            {/* Practicals, nearer the viewer */}
            <Layer tilt={tilt} depth={90} delay={0.7} bob={7} className="-right-[2%] top-0 w-[34%]">
              <RoundPhoto src="/auth/practical.webp" position="50% 40%" />
            </Layer>
            <Layer tilt={tilt} depth={130} delay={0.85} bob={9} className="-left-[3%] bottom-[3%] w-[28%]">
              <RoundPhoto src="/auth/experiment.webp" position="40% 40%" />
            </Layer>

            {/* What the school sees today */}
            <Layer tilt={tilt} depth={150} delay={1.05} enter="rise" bob={5} className="-right-[4%] top-[37%]">
              <div className={cn(card, "flex items-center gap-3 py-2.5 pl-2.5 pr-4")}>
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-control bg-primary-soft text-primary">
                  <FlaskConical className="h-[1.125rem] w-[1.125rem]" />
                </span>
                <span className="whitespace-nowrap">
                  <span className="block text-2xs text-fg-muted">Science practical · Class 9</span>
                  <span className="flex items-center gap-1 text-sm font-semibold leading-tight">
                    Marks saved <Check className="h-3.5 w-3.5 text-success" strokeWidth={3} />
                  </span>
                </span>
              </div>
            </Layer>
            <Layer tilt={tilt} depth={180} delay={1.15} enter="rise" bob={6} className="bottom-[4%] right-[8%]">
              <div className={cn(card, "w-[13.5rem] p-3")}>
                <div className="flex items-center gap-2.5">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-control bg-success-soft text-success">
                    <CalendarCheck2 className="h-[1.125rem] w-[1.125rem]" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-2xs text-fg-muted">Attendance · Class 7</span>
                    <span className="block text-sm font-semibold tabular-nums leading-tight">32 of 34 present</span>
                  </span>
                </div>
                <span className="mt-2.5 block h-1.5 overflow-hidden rounded-pill bg-surface-muted">
                  <motion.span
                    className="block h-full origin-left rounded-pill bg-success"
                    style={{ width: "94%" }}
                    initial={reduce ? false : { scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: 1, ease: EASE_OUT, delay: 1.6 }}
                  />
                </span>
              </div>
            </Layer>
          </motion.div>
        </motion.div>
      </div>
    </div>
  );
}
