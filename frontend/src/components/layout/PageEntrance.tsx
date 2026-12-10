import { useLayoutEffect, useRef, type ReactNode } from "react";

import { playPageEntrance } from "@/lib/pageEntrance";

/** Wraps a page (or a tab's content): give it a `key` and each new one makes an entrance. */
export function PageEntrance({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => (ref.current ? playPageEntrance(ref.current) : undefined), []);
  return (
    <div ref={ref} data-motion-scope>
      {children}
    </div>
  );
}
