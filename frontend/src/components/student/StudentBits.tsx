/** Small pieces shared by the student app's pages. */
import { useRef, useState, type ReactNode, type TouchEvent } from "react";
import { motion } from "framer-motion";
import { CloudOff, Loader2, RefreshCw } from "lucide-react";

import { HOUSE_BG } from "@/components/academics/state";
import { StatusChip } from "@/components/ui/StatusChip";
import { useT } from "@/hooks/useT";
import { cn } from "@/lib/utils";
import type { HouseColor } from "@/types/academics";

/** The house colour as a dot, always with the house name beside it (never colour alone). */
export function HouseDot({ name, color, className }: { name: string; color: HouseColor; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-sm text-fg-muted", className)}>
      <span aria-hidden className={cn("h-2.5 w-2.5 rounded-pill ring-2 ring-surface", HOUSE_BG[color])} />
      {name} House
    </span>
  );
}

/** "Saved for offline": the list shows what was last loaded on this device. */
export function OfflineChip({ show }: { show: boolean }) {
  const t = useT();
  if (!show) return null;
  return (
    <StatusChip tone="neutral" size="sm">
      <CloudOff aria-hidden className="h-3.5 w-3.5" />
      {t("student.savedOffline")}
    </StatusChip>
  );
}

/** A student page's title row: big, short, optional controls on the right. */
export function StudentPageTitle({ title, subtitle, aside }: { title: string; subtitle?: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 pb-1 pt-2">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight text-fg">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-fg-muted">{subtitle}</p>}
      </div>
      {aside}
    </div>
  );
}

const PULL_TRIGGER = 72;

/**
 * Pull down at the top of a list to load it again (touch screens). The page
 * scrolls inside `#main-content`, so the pull starts only when that is at the
 * top. Keyboard and mouse users get the regular Refresh button instead.
 */
export function PullToRefresh({ onRefresh, children }: { onRefresh: () => Promise<unknown>; children: ReactNode }) {
  const start = useRef<number | null>(null);
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);
  const scroller = () => document.getElementById("main-content");

  const onTouchStart = (e: TouchEvent) => {
    start.current = (scroller()?.scrollTop ?? 0) <= 0 && !busy ? e.touches[0].clientY : null;
  };
  const onTouchMove = (e: TouchEvent) => {
    if (start.current === null) return;
    const d = e.touches[0].clientY - start.current;
    setPull(d > 0 ? Math.min(110, d * 0.5) : 0);
  };
  const onTouchEnd = () => {
    if (start.current === null) return;
    start.current = null;
    if (pull >= PULL_TRIGGER * 0.6) {
      setBusy(true);
      setPull(48);
      void onRefresh().finally(() => {
        setBusy(false);
        setPull(0);
      });
    } else setPull(0);
  };

  return (
    <div onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} onTouchCancel={onTouchEnd}>
      <div aria-hidden={!busy} className="flex justify-center overflow-hidden" style={{ height: pull }}>
        {pull > 0 && (
          <span className="mt-3 grid h-8 w-8 place-items-center rounded-pill bg-surface text-primary shadow-card" role={busy ? "status" : undefined} aria-label={busy ? "Refreshing" : undefined}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <motion.span style={{ rotate: pull * 3 }}><RefreshCw className="h-4 w-4" /></motion.span>}
          </span>
        )}
      </div>
      {children}
    </div>
  );
}
