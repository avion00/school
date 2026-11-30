/**
 * Simulated delivery lifecycle (development only, until the SMS gateway and
 * push service report back): queued → sent → delivered → read → acted, with
 * realistic rates per channel and failure reasons. Feeds funnels and reports.
 */
import type { Channel, DeliveryState, DeliveryStatus, FailureReason, FunnelStep, Recipient } from "@/types/communication";

import { addMinutes } from "./time";

/** Chance of each step given the previous one, per channel. */
export const DELIVERY_RATES: Record<Channel, { delivered: number; read: number; acted: number }> = {
  app: { delivered: 0.996, read: 0.92, acted: 0.4 },
  sms: { delivered: 0.982, read: 0.84, acted: 0.3 },
  email: { delivered: 0.96, read: 0.55, acted: 0.2 },
  voice: { delivered: 0.9, read: 0.85, acted: 0.25 },
};

const REASONS: { reason: FailureReason; weight: number; channels: Channel[] }[] = [
  { reason: "invalid-number", weight: 0.45, channels: ["sms", "voice"] },
  { reason: "phone-off", weight: 0.35, channels: ["sms", "voice"] },
  { reason: "dnd", weight: 0.2, channels: ["sms"] },
  { reason: "bounced", weight: 1, channels: ["email"] },
  { reason: "no-contact", weight: 1, channels: ["app"] },
];

export const FAILURE_LABEL: Record<FailureReason, string> = {
  "invalid-number": "Invalid number",
  "phone-off": "Phone off",
  dnd: "DND",
  "no-contact": "No app login",
  bounced: "Email bounced",
};

function failureReason(rand: () => number, channel: Channel): FailureReason {
  const options = REASONS.filter((r) => r.channels.includes(channel));
  const total = options.reduce((a, r) => a + r.weight, 0);
  let x = rand() * total;
  for (const o of options) {
    x -= o.weight;
    if (x <= 0) return o.reason;
  }
  return options[0].reason;
}

export interface SimulateOptions {
  channel: Channel;
  sentAt: string;
  /** Lifecycle stops at this time (later steps haven't happened yet). */
  now: string;
  /** Scales the read chance (time of day, audience). */
  readBias?: number;
  /** The recipient's number is known bad (always fails). */
  badNumber?: boolean;
  /** Can this message be acted on (RSVP, acknowledge, pay)? */
  actionable?: boolean;
}

/** A recipient's history so far. Deterministic for a given `rand`. */
export function simulateDelivery(rand: () => number, { channel, sentAt, now, readBias = 1, badNumber = false, actionable = false }: SimulateOptions): { state: DeliveryState; history: DeliveryStatus[]; reason?: FailureReason } {
  const history: DeliveryStatus[] = [{ state: "queued", at: sentAt }];
  const step = (state: DeliveryState, minutes: number, reason?: FailureReason) => {
    const at = addMinutes(history[history.length - 1].at, minutes);
    if (at > now) return false;
    history.push(reason ? { state, at, reason } : { state, at });
    return true;
  };
  const rates = DELIVERY_RATES[channel];
  if (!step("sent", rand() < 0.9 ? 0 : 1)) return { state: "queued", history };
  if (badNumber || rand() > rates.delivered) {
    const reason = badNumber ? "invalid-number" : failureReason(rand, channel);
    step("failed", 1, reason);
    return { state: history[history.length - 1].state, history, reason: history[history.length - 1].reason };
  }
  if (!step("delivered", rand() < 0.95 ? 0 : 2)) return { state: "sent", history };
  if (rand() > Math.min(0.99, rates.read * readBias)) return { state: "delivered", history };
  // Most reads come within two hours; a long tail runs into the evening.
  const readAfter = rand() < 0.7 ? Math.round(rand() * 120) : 120 + Math.round(rand() * 480);
  if (!step("read", readAfter)) return { state: "delivered", history };
  if (!actionable || rand() > rates.acted) return { state: "read", history };
  if (!step("acted", 5 + Math.round(rand() * 600))) return { state: "read", history };
  return { state: "acted", history };
}

const ORDER: DeliveryState[] = ["queued", "sent", "delivered", "read", "acted"];
/** Has the recipient reached `state` (or gone past it)? Failed counts as sent only. */
export function reached(r: Pick<Recipient, "state">, state: DeliveryState): boolean {
  if (r.state === "failed") return state === "sent" || state === "queued";
  return ORDER.indexOf(r.state) >= ORDER.indexOf(state);
}

/** Sent → Delivered → Read → Acted counts. */
export function funnelOf(recipients: Pick<Recipient, "state">[], { acted = true }: { acted?: boolean } = {}): FunnelStep[] {
  const count = (s: DeliveryState) => recipients.filter((r) => reached(r, s)).length;
  const steps: FunnelStep[] = [
    { key: "sent", label: "Sent", value: count("sent") },
    { key: "delivered", label: "Delivered", value: count("delivered") },
    { key: "read", label: "Read", value: count("read") },
  ];
  if (acted) steps.push({ key: "acted", label: "Acted", value: count("acted") });
  return steps;
}

export const pct = (part: number, whole: number, digits = 0) => (whole ? Math.round((part / whole) * 100 * 10 ** digits) / 10 ** digits : 0);
