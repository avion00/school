import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useSession } from "@/components/access/useAccess";
import { checkCode } from "@/lib/access/legacy";
import type { AccessSubject } from "@/lib/access/evaluate";
import { NO_LINKS } from "@/lib/access/scope";
import { ACCESS_TODAY, setSignedInUser, subscribeSession, getSession } from "@/services/accessSession";
import { mockUser } from "@/services/platform/mockUser";
import { getMockSession, mockSessionVersion, subscribeMockSession } from "@/services/platform/authSession";
import { authService } from "@/services/authService";
import { MOCK_AUTH } from "@/services/source";
import { currentSchoolId, subscribeTenant } from "@/lib/tenancy/context";

import { setActiveSchool } from "./activeSchool";
import { api } from "./api";

export interface Organization {
  id: string;
  name: string;
  slug: string;
  region: string;
}

export interface User {
  id: string;
  email: string;
  full_name: string;
  is_platform_admin: boolean;
  is_superuser: boolean;
  is_student: boolean;
  is_guardian?: boolean;
  must_change_password?: boolean;
  is_teacher?: boolean;
  organization: Organization | null;
  /** Schools this user can switch between (more than one: show the switcher). */
  schools: SchoolOption[];
  /** School requests are scoped to; null = every accessible school. */
  active_school: string | null;
  can_view_all_schools: boolean;
  /** Timezone that decides "today" for the active school(s). */
  school_timezone: string;
  roles: string[];
  /** Effective in the active school (roles can be bound to one school). */
  permissions: string[];
}

export interface SchoolOption {
  id: string;
  name: string;
  code: string;
  timezone: string;
}

async function fetchMe(): Promise<User> {
  const { data } = await api.get<User>("/auth/me/");
  return data;
}

/**
 * Roles that get the same school-management nav access as a platform
 * admin. Principal already carries every real RBAC permission code
 * server-side (see backend seed_demo.py ROLE_PERMISSIONS — "everything"),
 * but a handful of nav items are gated behind the "superuser" sentinel,
 * which only `is_superuser`/`is_platform_admin` can ever satisfy. This
 * bridges that one frontend-only gap — it does not grant anything beyond
 * what a real permission code would (message moderation/export/settings
 * use their own distinct codes and stay correctly restricted).
 */
const SCHOOL_ADMIN_ROLES = ["Principal"];
export function isSchoolAdminRole(roles: string[]) {
  return SCHOOL_ADMIN_ROLES.some((r) => roles.includes(r));
}

/** The backend's role names expressed as access roles. */
function accessSubjectFor(user: User): AccessSubject {
  const known: Record<string, string> = { Principal: "principal", Admin: "principal", Accountant: "accountant", Teacher: "teacher", Student: "student", Parent: "parent" };
  const ids = user.is_superuser || user.is_platform_admin ? ["school-admin"] : [...new Set(user.roles.map((r) => known[r] ?? "staff"))];
  return {
    id: user.id,
    name: user.full_name || user.email,
    status: "active",
    roles: (ids.length ? ids : ["staff"]).map((roleId) => ({ roleId, source: "manual" as const })),
    twoStepEnabled: true,
    links: NO_LINKS,
  };
}

interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  hasPermission: (code: string) => boolean;
  /** Who the app is acting as: the signed-in user, a demo user or "view as". */
  currentUser: AccessSubject;
  /** Work in one school (or all, with null): refetches everything in that scope. */
  switchSchool: (schoolId: string | null) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  const me = useQuery({
    queryKey: ["me"],
    queryFn: fetchMe,
    retry: false,
    staleTime: 5 * 60 * 1000,
    enabled: !MOCK_AUTH,
  });

  // Demo data: the signed-in person comes from the mock session, not a server.
  useSyncExternalStore(subscribeMockSession, mockSessionVersion, mockSessionVersion);
  useSyncExternalStore(subscribeTenant, currentSchoolId, currentSchoolId);

  const session = useSession();
  const user = MOCK_AUTH ? mockUser(getMockSession()) : me.data;
  const isLoading = !MOCK_AUTH && me.isLoading;
  useEffect(() => {
    if (!MOCK_AUTH && me.data) setSignedInUser(accessSubjectFor(me.data));
  }, [me.data]);

  // Acting as someone else changes what every screen may show: load it all again.
  const lastSession = useRef(getSession());
  useEffect(
    () =>
      subscribeSession(() => {
        const next = getSession();
        const previous = lastSession.current;
        lastSession.current = next;
        if (next.user.id !== previous.user.id) void queryClient.resetQueries({ predicate: (q) => q.queryKey[0] !== "me" });
        else if (next.roles !== previous.roles) void queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] !== "me" });
      }),
    [queryClient],
  );

  const loginMutation = useMutation({
    mutationFn: (vars: { email: string; password: string }) =>
      api.post("/auth/login/", vars),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["me"] }),
  });

  const login = async (email: string, password: string) => {
    // Demo sign-in has its own steps: see routes/auth/SignInPage and authService.
    if (MOCK_AUTH) throw new Error("Demo sign-in goes through the sign-in page.");
    setActiveSchool(null); // a previous user's choice doesn't carry over
    await loginMutation.mutateAsync({ email, password });
  };

  const logout = async () => {
    if (MOCK_AUTH) {
      await authService.signOut();
      queryClient.clear();
      return;
    }
    try {
      await api.post("/auth/logout/");
    } finally {
      setActiveSchool(null);
      queryClient.setQueryData(["me"], null);
      queryClient.clear();
    }
  };

  const switchSchool = async (schoolId: string | null) => {
    // Demo accounts belong to one school.
    if (MOCK_AUTH) return;
    setActiveSchool(schoolId);
    // Reload the session first (permissions and timezone depend on the school),
    // then reset every other cached response, which belongs to the old scope;
    // queries on screen refetch in the new one.
    await queryClient.refetchQueries({ queryKey: ["me"] });
    await queryClient.resetQueries({ predicate: (q) => q.queryKey[0] !== "me" });
  };

  const hasPermission = (code: string) => {
    if (!user) return false;
    const options = { roles: session.roles, now: ACCESS_TODAY };
    // Demo data, or acting as a demo / viewed user: the access model decides.
    if (MOCK_AUTH || session.override) return checkCode(session.user, code, options) ?? false;
    return (
      user.is_superuser ||
      user.is_platform_admin ||
      (code === "superuser" && isSchoolAdminRole(user.roles)) ||
      user.permissions.includes(code)
    );
  };

  return (
    <AuthContext.Provider
      value={{ user: user ?? null, isLoading, login, logout, hasPermission, currentUser: session.user, switchSchool }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within an AuthProvider");
  return ctx;
}

// eslint-disable-next-line react-refresh/only-export-components
export { useCan, useCurrentUser } from "@/components/access/useAccess";
