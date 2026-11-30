/**
 * The two route groups. School screens need a member of the school, or a
 * platform person inside a live support session; platform screens need platform
 * staff. The server must enforce the same rules.
 */
import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { Ban, Building2, Lock } from "lucide-react";

import { SystemPage } from "@/components/system/SystemPage";
import { Button } from "@/components/ui/button";
import { useTenant } from "@/hooks/useTenant";
import { useAuth } from "@/lib/auth";
import { getMockSession } from "@/services/platform/authSession";
import { MOCK_AUTH } from "@/services/source";

export function SchoolGate() {
  const { school, isPlatform, supportSession } = useTenant();
  const { logout } = useAuth();
  const { pathname } = useLocation();
  if (!MOCK_AUTH) return <Outlet />;
  if (isPlatform) return supportSession && supportSession.schoolId === school?.id ? <Outlet /> : <Navigate to="/platform" replace state={{ from: pathname }} />;
  if (school?.status === "suspended" || school?.status === "archived") {
    const suspended = school.status === "suspended";
    return (
      <SystemPage
        standalone
        icon={suspended ? Ban : Building2}
        title={suspended ? "This school's account is suspended — contact support" : "This school's account is closed"}
        description={suspended ? "Your data is safe. Nobody can use the school until the account is reactivated." : "Sign-in is disabled for this school."}
        actions={
          <Button shape="pill" size="lg" onClick={() => void logout()}>
            Sign out
          </Button>
        }
      />
    );
  }
  return <Outlet />;
}

export function PlatformGate() {
  const session = getMockSession();
  useTenant();
  if (!session) return <Navigate to="/login" replace />;
  if (session.scope !== "platform") {
    return (
      <SystemPage
        standalone
        alert
        icon={Lock}
        badge="403"
        title="You don't have access"
        description="The platform console is for platform staff. Your school account can't open it."
        actions={
          <Button asChild shape="pill" size="lg">
            <Link to="/">Go to my home page</Link>
          </Button>
        }
      />
    );
  }
  return <Outlet />;
}
