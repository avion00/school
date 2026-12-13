/**
 * Starts tenancy for the running app: the access rules, the signed-in person,
 * the idle sign-out and the support-session clock.
 */
import { api } from "@/lib/api";
import { switchTenant } from "@/lib/tenancy/context";
import { getSession } from "@/services/accessSession";
import { ServiceError } from "@/services/source";
import { installTenancy } from "@/services/platform/accessPolicy";
import { getMockSession, restoreSchoolSubject, signOutSession } from "@/services/platform/authSession";
import { applySupportSubject, currentSupport, expireSupportSessions } from "@/services/platform/supportService";
import { platformValue, subscribePlatformSettings } from "@/services/platform/platformSettingsStore";
import { runScheduled } from "@/services/platform/platformSettingsService";
import { opsState, subscribeOps } from "@/services/platform/platformOpsStore";
import { expiredSession, expireSession } from "@/services/sessionExpiry";

const EXPIRY_CHECK_MS = 15_000;
const ACTIVITY = ["pointerdown", "keydown", "wheel", "touchstart"] as const;

/** Puts the signed-in person back in place after a reload. */
function restore() {
  const session = getMockSession();
  if (!session) return;
  if (session.scope === "platform") {
    expireSupportSessions();
    const support = currentSupport();
    if (support) {
      switchTenant(support.schoolId);
      applySupportSubject(support);
    }
    return;
  }
  if (!session.schoolId) return signOutSession();
  restoreSchoolSubject();
}

/** Danger Zone → "Sign everyone out": school sessions that began before then end (the platform team stays). */
function signOutIfForced() {
  const session = getMockSession();
  const before = opsState().signOutBefore;
  if (!session || session.scope !== "school" || !before) return;
  if ((session.startedAt ?? "") < before) signOutSession();
}

/** Signs people out after the time without activity set in the security rules. */
function watchIdle(): () => void {
  if (typeof window === "undefined") return () => {};
  let last = Date.now();
  const touch = () => (last = Date.now());
  ACTIVITY.forEach((type) => window.addEventListener(type, touch, { passive: true }));
  const timer = setInterval(() => {
    const session = getMockSession();
    if (!session) return touch();
    // The console has its own limit (Platform Settings → Security Rules); schools use theirs, capped by the platform.
    const minutes = session.scope === "platform" ? (platformValue("security.consoleTimeout") as number) : getSession().rules.sessionTimeoutMinutes;
    if (Date.now() - last < minutes * 60_000) return;
    touch();
    if (session.scope === "platform") return signOutSession();
    if (!expiredSession()) expireSession(`${window.location.pathname}${window.location.search}`);
  }, EXPIRY_CHECK_MS);
  return () => {
    clearInterval(timer);
    ACTIVITY.forEach((type) => window.removeEventListener(type, touch));
  };
}

/**
 * Demo sign-in has no server session: screens that read the server say so
 * instead of sending requests that could return another school's records.
 */
function keepOffTheServer() {
  api.interceptors.request.use(() => Promise.reject(new ServiceError("This screen reads the school server, which demo sign-in doesn't use.")));
}

export function startTenancy(): () => void {
  installTenancy();
  keepOffTheServer();
  try {
    restore();
  } catch (error) {
    console.error("The saved sign-in could not be restored.", error);
    signOutSession();
  }
  // Scheduled platform changes apply when their time comes (also at once after dev time travel).
  const due = () => {
    try {
      runScheduled();
    } catch (error) {
      console.error("A scheduled platform change could not be applied.", error);
    }
  };
  due();
  signOutIfForced();
  const timer = setInterval(() => {
    expireSupportSessions();
    due();
    signOutIfForced();
  }, EXPIRY_CHECK_MS);
  const stopScheduled = subscribePlatformSettings(() => queueMicrotask(due));
  const stopForced = subscribeOps(() => queueMicrotask(signOutIfForced));
  const stopIdle = watchIdle();
  return () => {
    clearInterval(timer);
    stopScheduled();
    stopForced();
    stopIdle();
  };
}
