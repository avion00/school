import { useState, useSyncExternalStore } from "react";
import { ArrowLeft, Clock3, KeyRound, Lock } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import { usePermissions, useSession } from "@/components/access/useAccess";
import { Button } from "@/components/ui/button";
import { StatusChip } from "@/components/ui/StatusChip";
import { pageName } from "@/config/pageNames";
import { useFormat } from "@/hooks/useFormat";
import { permissionLabel } from "@/lib/access/permissions";
import { homeFor, type Requirement } from "@/lib/access/routes";
import { ACCESS_TODAY } from "@/services/accessSession";
import { accessRequestService, durationText } from "@/services/accessRequestService";
import { USE_MOCKS } from "@/services/source";

import { RequestAccessDialog } from "./RequestAccessDialog";
import { SystemPage } from "./SystemPage";

/**
 * 403: what was asked for, what is missing in plain words, and a way to ask
 * for it (or the state of a request already made).
 */
export function ForbiddenView({ need, what: asked, route }: { need?: Requirement; /** "Viewing Fee Reports" (default: from the page). */ what?: string; route?: string }) {
  useSyncExternalStore(accessRequestService.subscribe, accessRequestService.version);
  const { user, roles } = useSession();
  const { meets } = usePermissions();
  const location = useLocation();
  const navigate = useNavigate();
  const format = useFormat();
  const [asking, setAsking] = useState(false);
  const target = route ?? location.pathname;
  const what = asked ?? `Viewing ${pageName(target) ?? "this page"}`;
  const home = homeFor(user, { roles, now: ACCESS_TODAY });
  const permission = need?.permission;
  const request = permission && USE_MOCKS ? accessRequestService.latestFor(permission) : null;
  const pending = request?.status === "pending" ? request : null;
  // Approved while this page was open: offer to continue. (Holding the permission isn't enough: a record can be outside one's scope.)
  const allowed = !!need && request?.status === "approved" && meets(need);
  const missing = permission ? `“${permissionLabel(permission)}”${need?.level === "school" ? " for the whole school" : ""}` : "the permission it needs";

  return (
    <SystemPage
      alert
      icon={allowed ? KeyRound : Lock}
      badge="403"
      title={allowed ? "You have access now" : "You don't have access"}
      description={allowed ? `${what} is open to you.` : `${what} needs ${missing}, which your account doesn't have.`}
      reference={permission}
      actions={
        <>
          {allowed ? (
            <Button asChild shape="pill" size="lg">
              <Link to={target}>Open it</Link>
            </Button>
          ) : permission && USE_MOCKS && !pending ? (
            <Button shape="pill" size="lg" onClick={() => setAsking(true)}>
              <KeyRound aria-hidden />
              Request access
            </Button>
          ) : (
            <Button asChild shape="pill" size="lg">
              <Link to={home}>Go to my home page</Link>
            </Button>
          )}
          <Button variant="outline-primary" shape="pill" size="lg" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate(home))}>
            <ArrowLeft aria-hidden />
            Go back
          </Button>
        </>
      }
    >
      {request && !allowed ? (
        <div role="status" className="flex items-start gap-3 rounded-tile bg-surface-muted p-3">
          <Clock3 aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
          <div className="text-sm">
            <p className="flex flex-wrap items-center gap-2 font-medium text-fg">
              {pending ? "Your request is waiting" : "Your last request"}
              <StatusChip tone={request.status === "pending" ? "warning" : request.status === "approved" ? "success" : "danger"}>
                {request.status === "pending" ? "Waiting" : request.status === "approved" ? "Approved" : "Refused"}
              </StatusChip>
            </p>
            <p className="mt-0.5 text-xs text-fg-muted">
              {durationText(request)} · sent {format.dateTime(request.requestedAt)}
              {request.decidedBy ? ` · answered by ${request.decidedBy}` : ""}
            </p>
          </div>
        </div>
      ) : undefined}
      {permission && <RequestAccessDialog open={asking} onOpenChange={setAsking} permission={permission} what={what} route={target} />}
    </SystemPage>
  );
}
