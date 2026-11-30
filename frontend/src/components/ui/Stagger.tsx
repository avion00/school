import type { ReactNode } from "react";
import { motion } from "framer-motion";

import { fadeUp, staggerContainer } from "@/lib/motion";
import { cn } from "@/lib/utils";

/**
 * Staggered fade-up entrance. Wrap a grid in <Stagger> and each cell in
 * <StaggerItem>; children enter 30ms apart. Layout classes go on the items.
 */
export function Stagger({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div className={className} variants={staggerContainer} initial="hidden" animate="show">
      {children}
    </motion.div>
  );
}

export function StaggerItem({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div className={cn("min-w-0", className)} variants={fadeUp}>
      {children}
    </motion.div>
  );
}
