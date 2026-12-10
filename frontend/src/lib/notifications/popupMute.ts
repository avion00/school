/**
 * "Mute pop-ups": stops the notification cards from popping up while keeping
 * every notification in the bell and its badge. Saved per person on this
 * browser, so it survives a reload. Urgent notifications still pop up.
 */
import { useSyncExternalStore } from "react";

import { currentSubject } from "@/services/accessSession";

const listeners = new Set<() => void>();
const keyFor = () => `notifications.popups-muted.${currentSubject().id}`;

export function popupsMuted(): boolean {
  try {
    return localStorage.getItem(keyFor()) === "1";
  } catch {
    return false;
  }
}

export function setPopupsMuted(muted: boolean) {
  try {
    if (muted) localStorage.setItem(keyFor(), "1");
    else localStorage.removeItem(keyFor());
  } catch {
    /* Private mode: the choice lasts until reload. */
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => e.key === keyFor() && l();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
};

export const usePopupsMuted = () => useSyncExternalStore(subscribe, popupsMuted, () => false);
