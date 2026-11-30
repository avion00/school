/**
 * How module stores raise and close notifications. Loaded on demand and run a
 * moment later, so a store that is still writing is never re-entered (the same
 * pattern as services/outbox). This file stays tiny: everything imports it.
 */
import type { NotificationType } from "@/lib/notifications/rules";
import type { Resolution } from "@/lib/notifications/resolve";
import type { EmitInput } from "@/lib/notifications/types";
import { accessNow, currentSubject } from "@/services/accessSession";
import { currentSchoolId, withTenant } from "@/lib/tenancy/context";

type Emit = Omit<EmitInput, "actor"> & { actor?: EmitInput["actor"] };

let queue: Promise<unknown> = Promise.resolve();

function later(run: (service: typeof import("@/services/notificationService")) => void) {
  // One after another, so a decision never overtakes the request it answers.
  const school = currentSchoolId();
  queue = queue
    .then(() => import("@/services/notificationService"))
    .then((service) => withTenant(school, () => run(service)))
    .catch((error) => {
      // The module's own change stands; a missing notice must not break it.
      if (import.meta.env.DEV) console.warn("Notification not delivered", error);
    });
}

export function emitNotification(type: NotificationType, input: Emit) {
  const me = currentSubject();
  const actor = input.auto ? null : input.actor !== undefined ? input.actor : { id: me.id, name: me.name };
  const at = input.at ?? accessNow();
  later((m) => m.notificationService.emit(type, { ...input, actor, at }));
}

/** The record was decided (here or elsewhere): close what is open about it. */
export function resolveNotification(resolution: Omit<Resolution, "by" | "at"> & { by?: string; at?: string }) {
  const by = resolution.by ?? currentSubject().name;
  const at = resolution.at ?? accessNow();
  later((m) => m.notificationService.resolve({ ...resolution, by, at }));
}

/** Tests: wait until everything raised so far has been delivered. */
export const notificationsSettled = () => queue;
