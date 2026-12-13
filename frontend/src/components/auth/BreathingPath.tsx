import { motion, useReducedMotion } from "framer-motion";

/**
 * An SVG path that slowly turns from one form into the other and back.
 * `forms` must use the same commands so the numbers can be blended.
 * Reduced motion: the first form, still.
 */
export function BreathingPath({ forms, duration = 16, delay = 0 }: { forms: readonly [string, string]; duration?: number; delay?: number }) {
  const reduce = useReducedMotion();
  if (reduce) return <path d={forms[0]} />;
  return (
    <motion.path
      initial={{ d: forms[0] }}
      animate={{ d: [forms[0], forms[1], forms[0]] }}
      transition={{ duration, delay, repeat: Infinity, ease: "easeInOut" }}
    />
  );
}
