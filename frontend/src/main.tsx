// First: moves saved data into the school's namespace and settles the school, before any store loads.
import "./services/platform/preboot";
import { lazy, StrictMode, Suspense } from "react";
import "@fontsource-variable/inter";
// Only downloaded when Nepali text needs it (unicode-range).
import "@fontsource-variable/noto-sans-devanagari";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "framer-motion";
import { Loader2 } from "lucide-react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";

import App from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { TopProgress } from "./components/layout/TopProgress";
import { listenForIntent } from "./lib/routePreload";
import { Toaster } from "./components/ui/sonner";
import { TooltipProvider } from "./components/ui/tooltip";
import { AuthProvider } from "./lib/auth";
import { ThemeProvider } from "./theme";
import { applyTheme } from "./theme/applyTheme";
import { themeFromSettings } from "./theme/fromSettings";
import "./index.css";
import { SettingsEffects } from "./components/settings/module/SettingsEffects";
import { TenantProvider } from "./components/tenancy/TenantProvider";
import { tenantQueryHash } from "./lib/tenancy/queryHash";
import { startTenancy } from "./services/platform/boot";
import { MOCK_AUTH } from "./services/source";

if (MOCK_AUTH) startTenancy();

// Apply the saved theme before React paints anything, so there is no flash.
applyTheme(themeFromSettings());

// Fetch a page's code as soon as the pointer reaches its link.
listenForIntent();

// Dev-only theme + mock-data playground (statically dropped from production builds).
const ThemeDevPanel = import.meta.env.DEV
  ? lazy(() => import("./components/dev/ThemeDevPanel").then((m) => ({ default: m.ThemeDevPanel })))
  : null;

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: false,
      // Going back to a page within half an hour shows its data at once and refreshes behind it.
      gcTime: 30 * 60_000,
      queryKeyHashFn: tenantQueryHash,
    },
  },
});

/**
 * A data router (rather than <BrowserRouter>) so pages can use useBlocker for
 * unsaved-changes guards. All routing still lives in App's <Routes>, rendered
 * under a single splat route.
 */
const router = createBrowserRouter(
  [
    {
      path: "*",
      element: (
        // Last line of defence; pages have their own boundary inside the shell.
        <ErrorBoundary variant="app">
          <TenantProvider>
            <AuthProvider>
              <Suspense fallback={<FullScreenLoading />}>
                <App />
              </Suspense>
            </AuthProvider>
          </TenantProvider>
        </ErrorBoundary>
      ),
    },
  ],
  {
    future: {
      v7_relativeSplatPath: true,
      v7_fetcherPersist: true,
      v7_normalizeFormMethod: true,
      v7_partialHydration: true,
      v7_skipActionErrorRevalidation: true,
    },
  },
);

function FullScreenLoading() {
  return (
    <div className="grid h-screen place-items-center text-muted-foreground">
      <Loader2 className="h-6 w-6 animate-spin" />
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider>
      <MotionConfig reducedMotion="user">
        <QueryClientProvider client={queryClient}>
          <SettingsEffects />
          <TooltipProvider delayDuration={200}>
            <RouterProvider router={router} future={{ v7_startTransition: true }} />
            <TopProgress />
            <Toaster />
            {ThemeDevPanel && (
              <Suspense fallback={null}>
                <ThemeDevPanel />
              </Suspense>
            )}
          </TooltipProvider>
        </QueryClientProvider>
      </MotionConfig>
    </ThemeProvider>
  </StrictMode>,
);
