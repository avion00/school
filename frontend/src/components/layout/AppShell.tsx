import type { ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";

import { cn } from "@/lib/utils";

/**
 * The rounded app container: sidebar rail + topbar + scrolling content, on a
 * tinted page background with a soft brand glow.
 *  - ≥ md: sidebar rail (icon-only when `collapsed`), container inset and rounded
 *  - < md: full-bleed; the sidebar opens as a drawer (`drawerOpen`)
 *  - `railFrom="lg"` (student app): the rail starts at lg; below it a
 *    `bottomBar` (tab bar) sits under the content instead of a drawer
 * Purely presentational; see PortalLayout for the wired-up version.
 */
export function AppShell({
  sidebar,
  drawerSidebar,
  topbar,
  collapsed,
  drawerOpen,
  onDrawerOpenChange,
  railFrom = "md",
  bottomBar,
  children,
}: {
  sidebar: ReactNode;
  /** Sidebar rendered inside the mobile drawer (usually the expanded variant). */
  drawerSidebar: ReactNode;
  topbar: ReactNode;
  collapsed: boolean;
  drawerOpen: boolean;
  onDrawerOpenChange: (open: boolean) => void;
  /** Where the sidebar rail starts (default md). */
  railFrom?: "md" | "lg";
  /** Pinned under the content below `railFrom` (a bottom tab bar). */
  bottomBar?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="h-dvh bg-bg print:h-auto print:bg-surface print:p-0">
      <a
        href="#main-content"
        className="sr-only z-50 bg-primary px-4 py-2 text-sm font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>

      <div className="relative flex h-full overflow-hidden bg-shell  md:shadow-shell print:block print:h-auto print:overflow-visible print:rounded-none print:shadow-none">
        <aside
          className={cn(
            "relative z-10 hidden shrink-0 overflow-hidden border-r border-border/60 print:hidden",
            railFrom === "lg" ? "lg:block" : "md:block",
            "transition-[width] duration-slow ease-out motion-reduce:transition-none",
            collapsed ? "w-sidebar-collapsed" : "w-sidebar",
          )}
        >
          {sidebar}
        </aside>

        <div className="relative flex min-w-0 flex-1 flex-col print:block">
          {/* Soft brand glow in the top corner (decorative). */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(50%_70%_at_75%_0%,hsl(var(--color-primary-glow)/0.7),transparent_70%)] print:hidden"
          />
          <div className="relative print:hidden">{topbar}</div>
          <main id="main-content" tabIndex={-1} className="relative flex-1 overflow-y-auto focus:outline-none print:overflow-visible">
            {children}
          </main>
          {bottomBar && <div className={cn("relative z-20 shrink-0 print:hidden", railFrom === "lg" ? "lg:hidden" : "md:hidden")}>{bottomBar}</div>}
        </div>
      </div>

      <Dialog.Root open={drawerOpen} onOpenChange={onDrawerOpenChange}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-fg/40 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 md:hidden" />
          <Dialog.Content
            aria-describedby={undefined}
            className="fixed inset-y-0 left-0 z-50 w-[min(18rem,85vw)] overflow-hidden shadow-pop focus:outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left data-[state=open]:duration-300 md:hidden"
          >
            <Dialog.Title className="sr-only">Navigation</Dialog.Title>
            {drawerSidebar}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
