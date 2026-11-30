/**
 * Settings automation (rule based), part of automationService: system alerts,
 * the simulated daily backup and the year-end reminder. Kept light so the app
 * shell can start it; heavy stores are loaded only when a rule needs them.
 */
import { isSchoolRunning } from "@/services/platform/running";
import { principalContactId } from "@/mocks/schools";
import { tenantState } from "@/lib/tenancy/tenantStore";
import { currentSchoolId, withTenant, captureSchool } from "@/lib/tenancy/context";
import { yearEndStatus } from "@/lib/settings/academicYear";
import { accessNow } from "@/services/accessSession";
import { emitNotification, resolveNotification } from "@/services/notify";
import { getSettingsState, logSettings, schoolSetting } from "@/services/settingsStore";

/** The main colour of an uploaded logo: only ever shown as a suggestion. */
export { colorFromImage as suggestThemeColour } from "@/lib/settings/images";

export interface SystemAlert {
  id: string;
  tone: "danger" | "warning" | "info";
  title: string;
  detail: string;
  to: string;
}

let raised: SystemAlert[] = [];
let version = 0;
const listeners = new Set<() => void>();
const publish = () => {
  version++;
  listeners.forEach((l) => l());
};

export function raiseAlert(alert: SystemAlert) {
  raised = [alert, ...raised.filter((a) => a.id !== alert.id)];
  publish();
}

export function resolveAlert(id: string) {
  if (!raised.some((a) => a.id === id)) return;
  raised = raised.filter((a) => a.id !== id);
  publish();
}

export const subscribeAlerts = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const alertsVersion = () => version;

/**
 * What needs attention now. `smsCredits` comes from Communication (omit it
 * when that store isn't loaded).
 */
export function systemAlerts(smsCredits?: number | null): SystemAlert[] {
  const state = getSettingsState();
  const out = [...raised];
  // Integrations that failed their last test (also after a reload).
  for (const key of Object.keys(state.school).filter((k) => k.startsWith("integrations."))) {
    const setting = state.school[key] as { enabled: boolean; status: string; message: string | null };
    const id = `integration-${key.slice("integrations.".length)}`;
    if (setting.enabled && setting.status === "failed" && !out.some((a) => a.id === id)) {
      out.push({ id, tone: "danger", title: `${key.slice(13)}: connection failing`, detail: setting.message ?? "The last test failed.", to: `/settings/integrations?field=${key}` });
    }
  }
  const threshold = schoolSetting("messaging.lowCreditThreshold");
  if (smsCredits !== undefined && smsCredits !== null && smsCredits < threshold) {
    out.push({ id: "sms-credits", tone: "warning", title: "SMS credits are running low", detail: `${smsCredits} left; you asked to be warned below ${threshold}.`, to: "/communication/campaigns" });
  }
  const ending = yearEndStatus(schoolSetting("academic.years"), accessNow());
  if (ending.due && ending.year) {
    out.push({ id: "year-end", tone: "info", title: "Prepare new year", detail: `${ending.year.name} ${ending.daysLeft! < 0 ? "has ended" : `ends in ${ending.daysLeft} days`}.`, to: "/settings/academic?rollover=1" });
  }
  return out;
}

/* ── Daily backup ─────────────────────────────────────────────────────── */

/** The backup time has passed since the last check and today has no automatic copy yet. */
export function backupDue(previous: string, now: string, time: string, lastAutoDay: string | null): boolean {
  const day = now.slice(0, 10);
  if (lastAutoDay === day) return false;
  const before = previous.slice(0, 10) === day ? previous.slice(11, 16) : "00:00";
  const after = now.slice(11, 16);
  return after >= time && before < time;
}

export async function runDailyBackup(at = accessNow()) {
  const school = currentSchoolId();
  const { createBackup } = await import("@/services/backupService");
  return withTenant(school, () => backUp(createBackup, at));
}

function backUp(createBackup: (typeof import("@/services/backupService"))["createBackup"], at: string) {
  try {
    const made = createBackup("auto", at);
    resolveAlert("backup-failed");
    resolveNotification({ module: "settings", recordId: "backup", types: ["backup-failed"], outcome: "Working again", by: "Automation" });
    emitNotification("backup-completed", { id: made.id, auto: "Daily automatic backup", at, data: { detail: made.fileName } });
    return true;
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Unknown problem.";
    raiseAlert({ id: "backup-failed", tone: "danger", title: "The daily backup failed", detail: reason, to: "/settings/data" });
    emitNotification("backup-failed", { id: "backup", auto: "Daily automatic backup", at, data: { reason } });
    logSettings({ section: "data", action: "backup-failed", label: "Automatic backup", after: reason, auto: true, at, revertable: false });
    return false;
  }
}

let lastCheck = "";

export async function checkSchedules(now = accessNow()) {
  const previous = lastCheck || now;
  lastCheck = now;
  const autos = schoolSetting("data.backups").filter((b) => b.type === "auto");
  if (schoolSetting("data.autoBackup") && backupDue(previous, now, schoolSetting("data.backupTime"), autos[0]?.at.slice(0, 10) ?? null)) await runDailyBackup(now);
}

let yearEndNotified = "";
tenantState("system-automation", {
  init: () => ({ raised: [] as SystemAlert[], version: 0, lastCheck: "", yearEndNotified: "" }),
  save: () => ({ raised, version, lastCheck, yearEndNotified }),
  load: (s) => ({ raised, version, lastCheck, yearEndNotified } = s),
});

/** Tells the School Admin once when the year is nearly over. */
export async function notifyYearEnd() {
  const ending = yearEndStatus(schoolSetting("academic.years"), accessNow());
  if (!ending.due || !ending.year || yearEndNotified === ending.year.id) return;
  yearEndNotified = ending.year.id;
  const school = currentSchoolId();
  const year = ending.year;
  const { toPeople } = await import("@/services/outbox");
  withTenant(school, () => {
    toPeople([principalContactId()], { source: "settings", trigger: "Academic year ending", channels: ["app"], title: "Prepare the new academic year", body: `${year.name} ends soon. Open Settings › Academic Year to run the New Year Rollover.`, label: "School Admin" });
    logSettings({ section: "academic", action: "reminded", label: "Year end reminder", after: `School Admin told that ${year.name} ends soon`, auto: true, revertable: false });
  });
}

/**
 * The dev scheduler: checks the clock while the app is open, for whichever
 * school is in use at each tick (only an active one, and never two in one run).
 * Returns a stop function.
 */
export function startSettingsAutomation(everyMs = 20_000): () => void {
  const run = async () => {
    if (!isSchoolRunning()) return;
    const here = captureSchool();
    await checkSchedules();
    await here(notifyYearEnd);
  };
  if (isSchoolRunning()) void checkSchedules();
  const first = setTimeout(() => void (isSchoolRunning() && notifyYearEnd()), 4_000);
  const timer = setInterval(() => void run(), everyMs);
  return () => {
    clearTimeout(first);
    clearInterval(timer);
  };
}
