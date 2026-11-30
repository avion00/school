/**
 * Channel planning: which channel(s) each recipient gets, quiet hours, and the
 * app-unread → SMS fallback.
 */
import type { Channel, Contact, DeliveryState, QuietHours } from "@/types/communication";

import { addDays, addHours, minuteOfDay, minutesOf, stampAt } from "./time";

export const DEFAULT_QUIET_HOURS: QuietHours = { from: "21:00", to: "07:00" };

/** Is "HH:MM" inside quiet hours (which may wrap past midnight)? */
export function inQuietHours(hhmm: string, qh: QuietHours = DEFAULT_QUIET_HOURS): boolean {
  const t = minutesOf(hhmm);
  const from = minutesOf(qh.from);
  const to = minutesOf(qh.to);
  if (from === to) return false;
  return from < to ? t >= from && t < to : t >= from || t < to;
}

/**
 * When a message due at `stamp` may actually go out: inside quiet hours it is
 * held until they end (next morning); emergencies always go at once.
 */
export function releaseAt(
  stamp: string,
  { emergency = false, quietHours = DEFAULT_QUIET_HOURS, respect = true }: { emergency?: boolean; quietHours?: QuietHours; respect?: boolean } = {},
): { at: string; held: boolean } {
  if (emergency || !respect) return { at: stamp, held: false };
  if (!inQuietHours(stamp.slice(11, 16), quietHours)) return { at: stamp, held: false };
  const date = stamp.slice(0, 10);
  const wraps = minutesOf(quietHours.from) > minutesOf(quietHours.to);
  // The evening side of a window that wraps past midnight releases tomorrow morning.
  const sameDay = !wraps || minuteOfDay(stamp) < minutesOf(quietHours.to);
  return { at: stampAt(sameDay ? date : addDays(date, 1), quietHours.to), held: true };
}

export type ChannelSkip = "opted-out" | "no-app" | "no-phone" | "no-email";

export interface ChannelPlan {
  contactId: string;
  channels: Channel[];
  /** Requested channels this person can't get, and why. */
  skipped: { channel: Channel; reason: ChannelSkip }[];
  /** App was requested, the person has no app, so SMS stands in. */
  substituted: boolean;
}

function unreachable(contact: Contact, channel: Channel): ChannelSkip | null {
  if (contact.optedOut.includes(channel)) return "opted-out";
  if (channel === "app") return contact.hasApp ? null : "no-app";
  if (channel === "email") return contact.email ? null : "no-email";
  return contact.phone ? null : "no-phone";
}

/** Channels per recipient from the requested ones, their preferences and contact details. */
export function planChannels(contact: Contact, requested: Channel[], { substituteSms = true }: { substituteSms?: boolean } = {}): ChannelPlan {
  const channels: Channel[] = [];
  const skipped: ChannelPlan["skipped"] = [];
  for (const ch of requested) {
    const why = unreachable(contact, ch);
    if (why) skipped.push({ channel: ch, reason: why });
    else channels.push(ch);
  }
  let substituted = false;
  if (substituteSms && channels.length === 0 && requested.includes("app") && !unreachable(contact, "sms")) {
    channels.push("sms");
    substituted = true;
  }
  return { contactId: contact.id, channels, skipped, substituted };
}

/** When the SMS fallback for an unread app message is due (quiet hours respected). */
export function fallbackDueAt(sentAt: string, afterHours: number, quietHours: QuietHours = DEFAULT_QUIET_HOURS): string {
  return releaseAt(addHours(sentAt, afterHours), { quietHours }).at;
}

/** Should the fallback SMS go now? Only while the app message is still unread. */
export function needsFallback(appState: DeliveryState, sentAt: string, afterHours: number | null, now: string, quietHours: QuietHours = DEFAULT_QUIET_HOURS): boolean {
  if (afterHours === null) return false;
  if (appState === "read" || appState === "acted" || appState === "failed") return false;
  return now >= fallbackDueAt(sentAt, afterHours, quietHours);
}
