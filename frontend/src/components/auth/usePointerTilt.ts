import { useEffect, type RefObject } from "react";
import { useMotionValue, useReducedMotion, useSpring } from "framer-motion";

/** Pointer position over `area` as -0.5…0.5, eased with a spring. */
export function usePointerTilt(area: RefObject<HTMLElement>) {
  const reduce = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 70, damping: 18, mass: 0.8 });
  const sy = useSpring(y, { stiffness: 70, damping: 18, mass: 0.8 });
  useEffect(() => {
    const el = area.current;
    if (!el || reduce) return;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      x.set((e.clientX - r.left) / r.width - 0.5);
      y.set((e.clientY - r.top) / r.height - 0.5);
    };
    const leave = () => {
      x.set(0);
      y.set(0);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
    };
  }, [area, reduce, x, y]);
  return { x: sx, y: sy };
}
