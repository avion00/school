import { Navigate } from "react-router-dom";

import { usePermissions } from "@/components/access/useAccess";
import { useAppTree } from "@/hooks/settings/useAppTree";
import { useSetting } from "@/hooks/settings/useSettings";
import { landingFor } from "@/lib/settings/homePages";

/** After signing in: the person's home page (their choice, else their role's), if they can open it. */
export function HomeRedirect() {
  const tree = useAppTree();
  const saved = useSetting("roles.homePage");
  const { canOpen } = usePermissions();
  return <Navigate to={landingFor(saved, tree, canOpen)} replace />;
}
