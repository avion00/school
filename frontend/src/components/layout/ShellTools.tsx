/**
 * The search palette and help panel the shell owns: opened from the topbar,
 * by keyboard (Ctrl/⌘ K), or by any page through services/helpBus.
 */
import { useReleases } from "@/hooks/useReleases";
import { tenantKey } from "@/lib/tenancy/storage";
import { lazy, Suspense, useEffect, useState } from "react";

import { useSession } from "@/components/access/useAccess";
import { APP_VERSION } from "@/config/releases";
import { onShellRequest, type SupportPrefill } from "@/services/helpBus";

const CommandPalette = lazy(() => import("@/components/search/CommandPalette").then((m) => ({ default: m.CommandPalette })));
const HelpPanel = lazy(() => import("@/components/help/HelpPanel").then((m) => ({ default: m.HelpPanel })));

const seenKey = (userId: string) => tenantKey(`seen-version:${userId}`);

const seenBy = (userId: string) => {
  try {
    return window.localStorage.getItem(seenKey(userId));
  } catch {
    return APP_VERSION;
  }
};

export function useShellTools(pathname: string) {
  const { user } = useSession();
  const [search, setSearch] = useState<{ open: boolean; query: string }>({ open: false, query: "" });
  const [help, setHelp] = useState<{ open: boolean; support: SupportPrefill | null }>({ open: false, support: null });
  const [seen, setSeen] = useState(() => seenBy(user.id));
  // The news stays on screen for the visit that first shows it.
  const [news, setNews] = useState(false);
  useEffect(() => setSeen(seenBy(user.id)), [user.id]);
  // The newest release, including notes published from Platform Settings.
  const latest = useReleases()[0]?.id ?? APP_VERSION;
  const hasNews = seen !== latest;
  // Loaded the first time it's asked for, then kept so closing animates.
  const [wanted, setWanted] = useState({ search: false, help: false });

  const openSearch = (query = "") => {
    setWanted((w) => ({ ...w, search: true }));
    setSearch({ open: true, query });
  };
  const openHelp = (support: SupportPrefill | null = null) => {
    setWanted((w) => ({ ...w, help: true }));
    setNews(hasNews);
    setHelp({ open: true, support });
    if (hasNews) {
      try {
        window.localStorage.setItem(seenKey(user.id), latest);
      } catch {
        /* Shown again next time. */
      }
      setSeen(latest);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        openSearch();
      }
    };
    window.addEventListener("keydown", onKey);
    const off = onShellRequest((request) => {
      if (request.type === "search") openSearch(request.query);
      else openHelp(request.type === "support" ? request.prefill : null);
    });
    return () => {
      window.removeEventListener("keydown", onKey);
      off();
    };
  });
  // Navigating closes both.
  useEffect(() => {
    setSearch((s) => ({ ...s, open: false }));
    setHelp((h) => ({ ...h, open: false }));
  }, [pathname]);

  const panels = (
    <Suspense fallback={null}>
      {wanted.search && <CommandPalette open={search.open} initialQuery={search.query} onOpenChange={(open) => setSearch((s) => ({ ...s, open }))} />}
      {wanted.help && <HelpPanel open={help.open} onOpenChange={(open) => setHelp((h) => ({ ...h, open }))} pathname={pathname} support={help.support} hasNews={news} />}
    </Suspense>
  );

  return { panels, openSearch, openHelp, hasNews };
}
