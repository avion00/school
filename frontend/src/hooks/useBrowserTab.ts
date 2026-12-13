import { useEffect } from "react";

/** The browser tab's name and icon while a screen is open (the icon only when one is set). */
export function useBrowserTab(title: string, favicon: string | null | undefined) {
  useEffect(() => {
    const before = document.title;
    document.title = title;
    return () => void (document.title = before);
  }, [title]);
  useEffect(() => {
    if (!favicon) return;
    const links = [...document.querySelectorAll<HTMLLinkElement>('link[rel="icon"]')];
    const before = links.map((l) => l.href);
    links.forEach((l) => (l.href = favicon));
    return () => links.forEach((l, i) => (l.href = before[i]));
  }, [favicon]);
}
