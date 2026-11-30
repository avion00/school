/**
 * "Preview on my screen": a theme shown for a short while without saving it.
 */
import type { ThemeSettings } from "./presets";

export interface ThemePreviewState {
  settings: ThemeSettings;
  /** When the preview ends (epoch ms). */
  until: number;
}

let preview: ThemePreviewState | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

const publish = (next: ThemePreviewState | null) => {
  preview = next;
  listeners.forEach((l) => l());
};

export const getThemePreview = () => preview;

export function subscribeThemePreview(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function startThemePreview(settings: ThemeSettings, seconds = 30) {
  clearTimeout(timer);
  timer = setTimeout(() => publish(null), seconds * 1000);
  publish({ settings, until: Date.now() + seconds * 1000 });
}

export function stopThemePreview() {
  clearTimeout(timer);
  if (preview) publish(null);
}
