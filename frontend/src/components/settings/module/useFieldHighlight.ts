import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";

/**
 * `?field=<key>` (from search and Change History): once the section is on
 * screen, scroll to the setting and flash it once.
 */
export function useFieldHighlight(ready: boolean) {
  const [params] = useSearchParams();
  const field = params.get("field");
  useEffect(() => {
    if (!field || !ready) return;
    let row: Element | null = null;
    let tries = 0;
    let timer = 0;
    const find = () => {
      row = document.querySelector(`[data-setting="${CSS.escape(field)}"]`);
      // The section may still be loading its data.
      if (!row) {
        if (tries++ < 30) timer = window.setTimeout(find, 100);
        return;
      }
      row.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
      row.classList.add("setting-flash");
      row.querySelector<HTMLElement>("input, button, select, textarea, [tabindex]")?.focus({ preventScroll: true });
      timer = window.setTimeout(() => row?.classList.remove("setting-flash"), 1800);
    };
    timer = window.setTimeout(find, 60);
    return () => {
      window.clearTimeout(timer);
      row?.classList.remove("setting-flash");
    };
  }, [field, ready]);
}
