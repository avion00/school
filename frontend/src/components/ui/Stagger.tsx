import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Layout wrappers for page sections. They used to fade their children in one
 * after another; on top of the page transition that made every page look slow
 * to arrive, so content now appears at once.
 */
export function Stagger({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={className}>{children}</div>;
}

export function StaggerItem({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("min-w-0", className)}>{children}</div>;
}
