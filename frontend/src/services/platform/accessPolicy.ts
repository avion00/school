/**
 * Installs the tenancy rules into the app: who may read or change a school's
 * data, how support actions appear in the logs, which schools run background
 * work, and the platform's setting defaults. Imported once at start-up.
 *
 * The backend must enforce all of this itself.
 */
import { currentSchoolId, setAccessPolicy } from "@/lib/tenancy/context";
import { NO_SESSION_MESSAGE, READ_ONLY_MESSAGE } from "@/lib/tenancy/support";
import { auditService, setAuditHooks } from "@/services/auditService";
import { setWriteObserver } from "@/services/tenantClient";
import { setPlatformDefaults } from "@/services/settingsStore";
import { platformCan } from "@/lib/access/platform";
import { getMockSession, platformUserOf } from "@/services/platform/authSession";
import { platformAudit } from "@/services/platform/platformAudit";
import { findSchool, platformState, subscribePlatform } from "@/services/platform/platformStore";
import { opsState } from "@/services/platform/platformOpsStore";
import { setRunningRule } from "@/services/platform/running";
import { currentSupport } from "@/services/platform/supportService";

export const PAUSED_MESSAGE = "Changes are paused for every school while the platform team fixes a problem. You can still look things up.";
export const SUSPENDED_MESSAGE = "This school's account is suspended — contact support.";

let system = 0;

/**
 * Platform bookkeeping that reads school figures (head-counts for the console,
 * setting up a new school). Synchronous; nothing in it is shown as school data.
 */
export function asSystem<T>(work: () => T): T {
  system++;
  try {
    return work();
  } finally {
    system--;
  }
}

export function installTenancy() {
  setAccessPolicy((schoolId, operation) => {
    if (system) return;
    const session = getMockSession();
    // Nobody signed in (a real server decides; tests exercise services directly).
    if (!session) return;
    if (session.scope === "platform") {
      // The Platform Super Admin runs every school, from the console or inside it.
      if (platformCan(platformUserOf(session.identityId)?.platformRoles ?? [], "platform.schools.manage")) return;
      const support = currentSupport();
      if (!support || support.schoolId !== schoolId) throw new Error(NO_SESSION_MESSAGE);
      if (operation === "write" && support.mode === "read-only") throw new Error(READ_ONLY_MESSAGE);
      return;
    }
    if (session.schoolId && session.schoolId !== schoolId) {
      // Only a member of both may act in both, and then one at a time.
      if (!platformState().memberships.some((m) => m.identityId === session.identityId && m.schoolId === schoolId)) {
        throw new Error("You don't have access to that school.");
      }
    }
    if (operation === "write" && opsState().paused) throw new Error(PAUSED_MESSAGE);
    const status = findSchool(schoolId)?.status;
    if (status === "suspended") throw new Error(SUSPENDED_MESSAGE);
    if (status === "archived") throw new Error("This school's account is closed.");
  });

  /* Support actions carry the support person's name, and are copied to the platform log. */
  setAuditHooks({
    actor: (actor) => {
      const support = currentSupport();
      return support && support.schoolId === currentSchoolId() && actor.id === `support-${support.platformUserId}` ? { ...actor, name: `Support: ${support.platformUserName}` } : actor;
    },
    recorded: (entry) => {
      const support = currentSupport();
      if (!support || support.schoolId !== currentSchoolId() || entry.actor.id !== `support-${support.platformUserId}` || entry.area === "support") return;
      platformAudit.record({
        actor: { id: support.platformUserId, name: support.platformUserName, role: "platform-support" },
        action: entry.action,
        item: `${entry.item} · ${findSchool(support.schoolId)?.name ?? support.schoolId}`,
        targets: [support.schoolId, support.id, entry.id],
      });
    },
  });

  // Automations run for active schools, and never under a support person's identity.
  // Every change made in a support session is logged, whether or not the module logs it itself.
  setWriteObserver((method) => {
    const support = currentSupport();
    if (!support || support.schoolId !== currentSchoolId()) return;
    auditService.record({ module: "security", area: "support-action", action: "support-write", item: `Support action: ${method.replace(/([A-Z])/g, " $1").toLowerCase()}`, targets: [support.id], reason: support.reason });
  });

  setRunningRule(() => {
    if (getMockSession()?.scope === "platform") return false;
    const status = findSchool(currentSchoolId())?.status;
    return status === "active" || status === "trial";
  });

  const defaults = () => setPlatformDefaults(platformState().settings.defaults);
  let applied = platformState().settings.defaults;
  defaults();
  subscribePlatform(() => {
    if (platformState().settings.defaults === applied) return;
    applied = platformState().settings.defaults;
    defaults();
  });
}
