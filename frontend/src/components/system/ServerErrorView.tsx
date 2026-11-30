import { Home, LifeBuoy, RefreshCw, ServerCrash } from "lucide-react";

import { Button } from "@/components/ui/button";
import { openSupport } from "@/services/helpBus";

import { SystemPage } from "./SystemPage";

/** 500: try again (re-mounts the page), go home, or report it with its code. */
export function ServerErrorView({ code, page, onRetry, standalone, stale }: { code: string; page: string; onRetry: () => void; standalone?: boolean; /** A new version was deployed while the tab was open. */ stale?: boolean }) {
  if (stale) {
    return (
      <SystemPage
        alert
        standalone={standalone}
        icon={RefreshCw}
        title="A new version is available"
        description="The app was updated while this tab was open. Reload to continue."
        actions={
          <Button shape="pill" size="lg" onClick={() => window.location.reload()}>
            <RefreshCw aria-hidden />
            Reload
          </Button>
        }
      />
    );
  }
  return (
    <SystemPage
      alert
      standalone={standalone}
      icon={ServerCrash}
      badge="500"
      title="Something went wrong on our side"
      description="This page couldn't be shown. The rest of the app still works, and the problem has been recorded."
      reference={code}
      actions={
        <>
          <Button shape="pill" size="lg" onClick={onRetry}>
            <RefreshCw aria-hidden />
            Try again
          </Button>
          {/* A full link: it must work even when the router itself failed. */}
          <Button asChild variant="outline-primary" shape="pill" size="lg">
            <a href="/">
              <Home aria-hidden />
              Go home
            </a>
          </Button>
          {!standalone && (
            <Button variant="ghost" shape="pill" size="lg" onClick={() => openSupport({ page, code })}>
              <LifeBuoy aria-hidden />
              Report problem
            </Button>
          )}
        </>
      }
    />
  );
}
