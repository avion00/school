/**
 * Dev only: back to the demo's first day. The mock stores live in memory, so a
 * reload rebuilds them; saved settings are cleared first.
 */
import { resetSettingsStore, settingsKey } from "@/services/settingsStore";

export function resetDemoData() {
  resetSettingsStore();
  try {
    window.localStorage.removeItem(settingsKey());
  } catch {
    /* nothing was saved */
  }
  window.location.assign("/settings");
}
