import { toNepaliDigits } from "@/lib/settings/calendar";

/**
 * Writes the digits of a printed sheet in Nepali, including content that
 * arrives later. Elements marked `data-keep-digits` (codes people type back in)
 * stay as they are. Returns a cleanup.
 */
export function keepNepaliDigits(root: HTMLElement): () => void {
  const convert = () => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.nodeValue ?? "";
      if (!/\d/.test(text) || node.parentElement?.closest("[data-keep-digits], style, script, svg")) continue;
      node.nodeValue = toNepaliDigits(text);
    }
  };
  convert();
  const observer = new MutationObserver(convert);
  observer.observe(root, { childList: true, subtree: true, characterData: true });
  return () => observer.disconnect();
}
