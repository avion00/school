import { useLayoutEffect, useState } from "react";

/**
 * The height that takes an element down to the bottom of the page area, so a
 * split view (list + chat) fits the screen and only its own panes scroll.
 * Attach `ref`, apply `height`; never smaller than `min` pixels.
 */
export function useFillHeight(min = 400) {
  const [node, ref] = useState<HTMLElement | null>(null);
  const [height, setHeight] = useState<number>();

  useLayoutEffect(() => {
    const main = document.getElementById("main-content");
    if (!node || !main) return;
    const measure = () => {
      // offsetTop, not the on-screen box: entrance animations and scrolling don't change it.
      let top = 0;
      for (let el: HTMLElement | null = node; el && el !== main; el = el.offsetParent as HTMLElement | null) top += el.offsetTop;
      const gap = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      setHeight(Math.max(min, Math.floor(main.clientHeight - top - gap)));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(measure);
    watch.observe(main);
    // Banners and headers above can change height too.
    for (const child of main.children) watch.observe(child);
    return () => watch.disconnect();
  }, [node, min]);

  return { ref, height };
}
