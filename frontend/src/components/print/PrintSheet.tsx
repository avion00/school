import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { getFormatConfig } from "@/lib/format";
import { keepNepaliDigits } from "@/lib/format/printDigits";

/**
 * A print-only sheet rendered at the end of <body>. While mounted, printing
 * outputs only this sheet on A4 (see styles/print.css); on screen it is
 * invisible. Use with the `usePrint` hook.
 */
export function PrintSheet({ children, title }: { children: ReactNode; title?: string }) {
  useEffect(() => {
    document.body.classList.add("has-print-sheet");
    const previous = document.title;
    if (title) document.title = title;
    return () => {
      document.body.classList.remove("has-print-sheet");
      document.title = previous;
    };
  }, [title]);
  // Settings › Regional can print numbers in Nepali digits on every document.
  const sheet = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => (sheet.current && getFormatConfig().printDigits === "ne" ? keepNepaliDigits(sheet.current) : undefined), []);
  return createPortal(
    <div ref={sheet} className="print-sheet">
      {children}
    </div>,
    document.body,
  );
}
