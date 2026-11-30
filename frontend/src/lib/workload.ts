export type WorkloadTone = "success" | "warning" | "danger";

/** Green under the limit, amber at it, red over it. */
export function workloadTone(used: number, limit: number): WorkloadTone {
  if (used > limit) return "danger";
  if (used >= limit) return "warning";
  return "success";
}
