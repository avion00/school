/**
 * Whether background work (automations, schedulers, simulated streams) may run
 * for the current school: only for schools that are active or on trial. The
 * platform store sets the rule when it loads.
 */
let rule: () => boolean = () => true;

export function setRunningRule(next: () => boolean) {
  rule = next;
}

export const isSchoolRunning = () => rule();
