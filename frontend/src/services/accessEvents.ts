/**
 * How other modules tell Users & Access that a record changed. Delivered a
 * moment later and loaded on demand, so a store that is still writing is never
 * re-entered (the same pattern as services/outbox).
 */
import { captureSchool } from "@/lib/tenancy/context";
import type { AccessEvent } from "@/services/accessStore";

export function emitAccessEvent(event: AccessEvent) {
  // The school the record belongs to, even if the app has moved on by then.
  const here = captureSchool();
  void import("@/services/accessStore")
    .then((m) => here(() => m.applyAccessEvent(event)))
    .catch(() => {
      // The source module's change stands; accounts can be created from school records.
    });
}
