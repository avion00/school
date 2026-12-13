/** The signed-in person in the shape the app's screens expect, from the mock session. */
import { platformRoleName } from "@/lib/access/platform";
import { currentSchoolId } from "@/lib/tenancy/context";
import { getSession, signedInSubject } from "@/services/accessSession";
import { identityById, platformUserOf, type MockSession } from "@/services/platform/authSession";
import { findSchool } from "@/services/platform/platformStore";
import type { User } from "@/lib/auth";

/**
 * Role names the layouts read. Demo data uses the staff frame for everyone and
 * narrows it by permission (the parent, student and teacher portals need a
 * server), so the portal-selecting names are not used here.
 */
const ROLE_NAME: Record<string, string> = {
  "school-admin": "School Admin", principal: "Principal", accountant: "Accountant", "exam-coordinator": "Exam Coordinator",
  "class-teacher": "Class Teacher", teacher: "Subject Teacher", staff: "Staff", student: "Learner", parent: "Guardian",
};

let cache: { key: string; user: User } | null = null;

/** Null while signed out. */
export function mockUser(session: MockSession | null): User | null {
  if (!session) return null;
  const identity = identityById(session.identityId);
  if (!identity) return null;
  const platform = session.scope === "platform";
  const schoolId = session.schoolId ?? (platform ? currentSchoolId() : null);
  if (!platform && !schoolId) return null;
  const school = findSchool(schoolId);
  const subject = signedInSubject();
  const roles = platform
    ? (platformUserOf(identity.id)?.platformRoles ?? []).map(platformRoleName)
    : subject.roles.map((r) => ROLE_NAME[r.roleId] ?? getSession().roles.find((x) => x.id === r.roleId)?.name ?? "Staff");
  const key = [identity.id, session.scope, schoolId, session.supportSessionId, roles.join()].join("|");
  if (cache?.key === key) return cache.user;
  const user: User = {
    id: platform ? identity.id : subject.id,
    email: identity.email,
    full_name: platform ? identity.name : subject.name,
    is_platform_admin: false,
    is_superuser: false,
    // A student account opens the student app (/s); everyone else the staff frame.
    is_student: !platform && subject.roles.length > 0 && subject.roles.every((r) => r.roleId === "student"),
    is_guardian: false,
    is_teacher: false,
    organization: school ? { id: school.id, name: school.name, slug: school.slug, region: "Nepal" } : null,
    // An account is in one school: there is nothing to switch between.
    schools: [],
    active_school: schoolId,
    can_view_all_schools: false,
    school_timezone: school?.timezone ?? "Asia/Kathmandu",
    roles: roles.length ? roles : ["Staff"],
    permissions: [],
  };
  cache = { key, user };
  return user;
}
