import { useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarClock, Clock, CreditCard, FlaskConical, Palette, X } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";

import { QuickSignIn } from "@/components/dev/QuickSignIn";
import { TenantControls } from "@/components/dev/TenantControls";
import { UserSwitcher } from "@/components/dev/UserSwitcher";
import { MOCK_AUTH } from "@/services/source";
import { getGatewayOutcome, setGatewayOutcome, subscribeGatewayOutcome, type GatewayStatus } from "@/services/payments";
import { platformDayOffset, platformNow, setPlatformDayOffset, subscribePlatformSettings } from "@/services/platform/platformSettingsStore";
import { runScheduled } from "@/services/platform/platformSettingsService";
import { UtilityControls } from "@/components/dev/UtilityControls";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconButton } from "@/components/ui/icon-button";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { dashboardKeys } from "@/hooks/dashboard/useDashboard";
import { financeKeys } from "@/hooks/finance/useFinance";
import { useSchoolNow } from "@/hooks/useSchoolNow";
import { formatTime } from "@/lib/attendance";
import { popIn } from "@/lib/motion";
import { simulateClock } from "@/services/automationService";
import { useTheme, type ThemeMode } from "@/theme";
import { getDevClock } from "@/services/clock";
import { getMockScenario, MOCK_SCENARIOS, setMockScenario, subscribeMockScenario, type MockScenario } from "@/services/mockScenario";

const SCENARIO_LABEL: Record<MockScenario, string> = { normal: "Normal", slow: "Slow", empty: "Empty", error: "Error" };

/** Moments worth checking live views at (Regular Day bell). */
const CLOCK_PRESETS = [
  { time: "08:50", label: "Before school" },
  { time: "09:20", label: "P1" },
  { time: "10:50", label: "Break" },
  { time: "11:40", label: "P3 ends" },
  { time: "12:40", label: "Lunch" },
  { time: "15:20", label: "P8" },
  { time: "16:00", label: "After school" },
];

/** Time travel for the school clock (Now line, current period, presence). */
function SchoolClockControls() {
  const now = useSchoolNow(1000);
  const qc = useQueryClient();
  const travelling = Boolean(getDevClock());
  const go = (time: string | null) => {
    simulateClock(time ? { date: "", time } : null);
    // Views derived on the server side of the mock read the clock when fetched.
    for (const queryKey of [["timetable"], ["teachers"], ["attendance"], ["dashboard"]]) void qc.invalidateQueries({ queryKey });
  };
  const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  return (
    <div className="space-y-2 border-t border-border pt-4">
      <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-fg-muted">
        <Clock className="h-3.5 w-3.5" aria-hidden />
        School clock
      </p>
      <p className="text-sm text-fg" aria-live="polite">
        <span className="tabular font-semibold">{formatTime(hhmm)}</span>
        <span className="text-fg-muted"> · {travelling ? "time travel" : "real / pinned"}</span>
      </p>
      <div className="flex flex-wrap gap-1.5">
        {CLOCK_PRESETS.map((p) => (
          <Button key={p.time} size="xs" variant={hhmm === p.time ? "soft" : "outline"} onClick={() => go(p.time)} title={formatTime(p.time)}>
            {p.label}
          </Button>
        ))}
        <Button size="xs" variant="ghost" disabled={!travelling} onClick={() => go(null)}>
          Real time
        </Button>
      </div>
    </div>
  );
}

/** Time travel for the platform's own date (scheduled Platform Settings changes), in whole days. */
function PlatformDateControls() {
  const offset = useSyncExternalStore(subscribePlatformSettings, platformDayOffset, platformDayOffset);
  const go = (days: number) => {
    setPlatformDayOffset(days);
    runScheduled();
  };
  return (
    <div className="space-y-2 border-t border-border pt-4">
      <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-fg-muted">
        <CalendarClock className="h-3.5 w-3.5" aria-hidden />
        Platform date
      </p>
      <p className="text-sm text-fg" aria-live="polite">
        <span className="tabular font-semibold">{new Date(platformNow()).toLocaleDateString()}</span>
        <span className="text-fg-muted"> · {offset ? `+${offset} ${offset === 1 ? "day" : "days"}` : "today"}</span>
      </p>
      <div className="flex flex-wrap gap-1.5">
        {[1, 7, 30].map((d) => (
          <Button key={d} size="xs" variant={offset === d ? "soft" : "outline"} onClick={() => go(d)}>
            +{d} {d === 1 ? "day" : "days"}
          </Button>
        ))}
        <Button size="xs" variant="ghost" disabled={!offset} onClick={() => go(0)}>
          Today
        </Button>
      </div>
    </div>
  );
}

/** What the mock payment gateways answer (eSewa, Khalti, Fonepay, ConnectIPS). */
function GatewayControls() {
  const outcome = useSyncExternalStore(subscribeGatewayOutcome, getGatewayOutcome, getGatewayOutcome);
  return (
    <div className="space-y-2 border-t border-border pt-4">
      <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-fg-muted">
        <CreditCard className="h-3.5 w-3.5" aria-hidden />
        Payment gateways answer
      </p>
      <SegmentedControl<GatewayStatus>
        ariaLabel="Payment gateways answer"
        semantics="radio"
        size="sm"
        value={outcome}
        onChange={setGatewayOutcome}
        options={[
          { value: "succeeded", label: "Success" },
          { value: "failed", label: "Failure" },
          { value: "pending", label: "Pending" },
        ]}
      />
    </div>
  );
}

/**
 * DEV ONLY (rendered behind import.meta.env.DEV in main.tsx, so it is not in
 * production builds). Try theme settings and force mock services into
 * slow / empty / error to check skeletons, empty and error states.
 */
export function ThemeDevPanel() {
  const { mode, setMode } = useTheme();
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  const scenario = useSyncExternalStore(subscribeMockScenario, getMockScenario);

  const changeScenario = (next: MockScenario) => {
    setMockScenario(next);
    // Drop cached dashboard data so every widget reloads under the new scenario.
    void qc.resetQueries({ queryKey: dashboardKeys.all });
    void qc.resetQueries({ queryKey: financeKeys.all });
  };

  return (
    <div className="fixed bottom-4 right-4 z-[60] flex flex-col items-end gap-3 print:hidden [body:has([data-chat-composer])_&]:bottom-36">
      <AnimatePresence>
        {open && (
          <motion.div variants={popIn} initial="hidden" animate="show" exit="exit" style={{ transformOrigin: "bottom right" }}>
            <Card className="max-h-[80dvh] w-80 overflow-y-auto shadow-pop">
              <div className="space-y-5 p-card">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-fg">Theme playground</p>
                  <span className="rounded-pill bg-warning-soft px-2 py-0.5 text-2xs font-medium text-warning">dev only</span>
                </div>
                {/* Colours, font and size live in Settings › Appearance; only the quick mode switch stays here. */}
                <div className="space-y-2">
                  <SegmentedControl<ThemeMode>
                    ariaLabel="Color mode"
                    value={mode}
                    onChange={setMode}
                    options={[
                      { value: "light", label: "Light" },
                      { value: "dark", label: "Dark" },
                      { value: "system", label: "System" },
                    ]}
                  />
                  <a href="/settings/appearance" className="inline-block text-sm font-medium text-primary hover:underline">
                    Open Appearance settings
                  </a>
                </div>
                <div className="space-y-2 border-t border-border pt-4">
                  <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-fg-muted">
                    <FlaskConical className="h-3.5 w-3.5" aria-hidden />
                    Mock data
                  </p>
                  <SegmentedControl
                    options={MOCK_SCENARIOS.map((s) => ({ value: s, label: SCENARIO_LABEL[s] }))}
                    value={scenario}
                    onChange={changeScenario}
                    ariaLabel="Mock data scenario"
                  />
                </div>
                <SchoolClockControls />
                <PlatformDateControls />
                <GatewayControls />
                {MOCK_AUTH && <QuickSignIn />}
                {MOCK_AUTH && <TenantControls />}
                <UserSwitcher />
                <UtilityControls />
              </div>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
      <IconButton
        icon={open ? X : Palette}
        label={open ? "Close theme playground" : "Open theme playground"}
        variant="solid"
        size="lg"
        className="shadow-pop"
        onClick={() => setOpen((o) => !o)}
      />
    </div>
  );
}
