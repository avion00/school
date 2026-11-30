import { useCallback, useEffect, useState } from "react";

import { applyTheme } from "@/theme/applyTheme";
import { themeFromSettings } from "@/theme/fromSettings";

/**
 * Print a dedicated sheet: `print()` sets `printing` (mount your <PrintSheet>
 * while it is true), waits a frame for it to render, opens the browser's
 * print dialog (which also offers "Save as PDF"), and resets afterwards.
 * Paper is white, so a dark theme switches to light while printing.
 */
export function usePrint() {
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    if (!printing) return;
    const theme = document.documentElement.classList.contains("dark") ? themeFromSettings() : null;
    if (theme) applyTheme({ ...theme, mode: "light" });
    const done = () => setPrinting(false);
    window.addEventListener("afterprint", done);
    // Two frames: one to commit the sheet, one for images/QR codes to lay out.
    const id = requestAnimationFrame(() => requestAnimationFrame(() => window.print()));
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener("afterprint", done);
      if (theme) applyTheme(theme);
    };
  }, [printing]);

  const print = useCallback(() => setPrinting(true), []);
  return { printing, print };
}
