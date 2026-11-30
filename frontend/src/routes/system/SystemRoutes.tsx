import { useState } from "react";
import { ArrowLeft, ArrowRight, Compass, EyeOff, History, Home, Link2Off, LinkIcon, RefreshCw, Search, Send, WifiOff } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";

import { usePermissions, useSession } from "@/components/access/useAccess";
import { ForbiddenView } from "@/components/system/ForbiddenView";
import { ServerErrorView } from "@/components/system/ServerErrorView";
import { SystemPage } from "@/components/system/SystemPage";
import { MaintenanceScreen } from "@/components/Maintenance";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { IconTile } from "@/components/ui/IconTile";
import { Input } from "@/components/ui/input";
import { useOnline } from "@/hooks/useOnline";
import { useAuth } from "@/lib/auth";
import { routeRequirement } from "@/lib/access/routes";
import { errorCode } from "@/services/errorLog";
import { openSearch } from "@/services/helpBus";
import { checkLink, sendNewLink } from "@/services/linkTokens";
import { recentRoutes } from "@/services/recentRoutes";

function BackButton() {
  const navigate = useNavigate();
  return (
    <Button variant="outline-primary" shape="pill" size="lg" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate("/"))}>
      <ArrowLeft aria-hidden />
      Go back
    </Button>
  );
}

function HomeButton() {
  return (
    <Button asChild shape="pill" size="lg">
      <Link to="/">
        <Home aria-hidden />
        Go to my home page
      </Link>
    </Button>
  );
}

export function NotFoundPage() {
  const { user } = useSession();
  const recent = recentRoutes(user.id);
  return (
    <SystemPage icon={Compass} badge="404" title="Page not found" description="This page doesn't exist or has moved." actions={<><HomeButton /><BackButton /></>}>
      <button
        type="button"
        onClick={() => openSearch()}
        className="flex h-11 w-full items-center gap-3 rounded-pill border border-border bg-surface px-4 text-sm text-fg-muted shadow-card transition-colors duration-fast hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
      >
        <Search aria-hidden className="h-4 w-4" />
        Search students, pages and actions…
      </button>
      {recent.length > 0 && (
        <section aria-labelledby="recent-pages" className="mt-4">
          <h2 id="recent-pages" className="mb-2 flex items-center gap-2 text-2xs font-semibold uppercase tracking-wider text-fg-muted">
            <History aria-hidden className="h-3.5 w-3.5" />
            Recently visited
          </h2>
          <ul className="space-y-2">
            {recent.map((r) => (
              <li key={r.path}>
                <Link to={r.path} className="flex items-center gap-3 rounded-pill border border-border p-2 pl-3 transition-colors duration-fast hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-fg">{r.name}</span>
                    <span className="block truncate text-xs text-fg-muted">{r.path}</span>
                  </span>
                  <IconTile icon={ArrowRight} size="sm" round />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </SystemPage>
  );
}

/** /403 on its own (?need=… for testing): the guard renders the same view in place. */
export function ForbiddenPage() {
  const need = routeRequirement(new URLSearchParams(window.location.search).get("page") ?? "/finance/reports") ?? undefined;
  const page = new URLSearchParams(window.location.search).get("page") ?? "/finance/reports";
  const { meets } = usePermissions();
  return <ForbiddenView need={need && !meets(need) ? need : undefined} route={page} />;
}

export function ServerErrorPage() {
  const [code] = useState(errorCode);
  return <ServerErrorView code={code} page="/error" onRetry={() => window.location.reload()} />;
}

export function OfflinePage() {
  const online = useOnline();
  return (
    <SystemPage
      alert={!online}
      icon={WifiOff}
      title={online ? "You're back online" : "You're offline"}
      description={online ? "The connection is working again." : "This page needs a connection. Pages you opened before stay readable, and attendance, marks and notice drafts are kept and sent later."}
      actions={
        <>
          <Button shape="pill" size="lg" onClick={() => window.location.reload()}>
            <RefreshCw aria-hidden />
            Try again
          </Button>
          <BackButton />
        </>
      }
    />
  );
}

export function FeatureDisabledPage({ reason = "This feature isn't turned on for your school. Contact your administrator." }: { reason?: string }) {
  return <SystemPage icon={EyeOff} title="Feature turned off" description={reason} actions={<><HomeButton /><BackButton /></>} />;
}

export function MaintenancePage() {
  const { logout } = useAuth();
  return <MaintenanceScreen onLogout={() => void logout()} />;
}

/** /link/:token (invite and password-reset links) and /link-expired. */
export function LinkExpiredPage() {
  const { token = "reset-demo-expired" } = useParams();
  const [found] = useState(() => checkLink(token));
  const [email, setEmail] = useState(found.state === "unknown" ? "" : found.link.sentTo);
  const [sent, setSent] = useState("");

  if (found.state === "valid") {
    return (
      <SystemPage
        standalone
        icon={LinkIcon}
        title={found.link.kind === "invite" ? "Welcome" : "Reset your password"}
        description={`This link for ${found.link.sentTo} is working. Continue to sign in.`}
        actions={
          <Button asChild shape="pill" size="lg">
            <Link to="/login">Continue</Link>
          </Button>
        }
      />
    );
  }
  return (
    <SystemPage
      standalone
      icon={Link2Off}
      title="This link has expired"
      description={sent ? `A new link is on its way to ${sent}. It works for seven days.` : "For your security, invitation and password links stop working after a while."}
      actions={
        <Button asChild variant="outline-primary" shape="pill" size="lg">
          <Link to="/login">Back to sign in</Link>
        </Button>
      }
    >
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!/^\S+@\S+\.\S+$/.test(email)) return void toast.error("Enter your email address.");
          sendNewLink(found.state === "unknown" ? null : found.link, email);
          setSent(email);
          toast.success("A new link was sent.");
        }}
      >
        <FormField label="Send a new link to">
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@school.edu.np" />
        </FormField>
        <Button type="submit" shape="pill" size="lg" className="w-full">
          <Send aria-hidden />
          Send a new link
        </Button>
      </form>
    </SystemPage>
  );
}
