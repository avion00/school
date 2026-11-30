import { Suspense, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BarChart3, CloudUpload, Filter, LayoutDashboard, Plus, Upload, Wallet } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";

import { usePermissions } from "@/components/access/useAccess";
import { RangeTabs } from "@/components/dashboard/RangeTabs";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dropdown } from "@/components/ui/Dropdown";
import { SegmentedControl, type SegmentOption } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { dashboardKeys } from "@/hooks/dashboard/useDashboard";
import { useAuth } from "@/lib/auth";
import { downloadCsv } from "@/lib/csv";
import { formatNPR, formatTime } from "@/lib/format";
import { lazyNamed } from "@/lib/lazyRoute";
import { panelSwap } from "@/lib/motion";
import { BillingPage } from "@/routes/BillingPage";
import type { ClassLevel, ClassPerformance, MethodFilter, Payment, TimeRange } from "@/types/dashboard";

const OverviewTab = lazyNamed(() => import("@/components/dashboard/overview/OverviewTab"), "OverviewTab");
const AcademicsTab = lazyNamed(() => import("@/components/dashboard/academics/AcademicsTab"), "AcademicsTab");
const FinanceTab = lazyNamed(() => import("@/components/dashboard/finance/FinanceTab"), "FinanceTab");

type View = "overview" | "academics" | "finance";

const VIEWS: SegmentOption<View>[] = [
  { value: "overview", label: "Overview", icon: LayoutDashboard },
  { value: "academics", label: "Academics", icon: BarChart3 },
  { value: "finance", label: "Finance", icon: Wallet },
];

const HEADER: Record<View, { title: string; description: string }> = {
  overview: { title: "Dashboard", description: "Manage your school, track progress, and stay on top of everything." },
  academics: { title: "Academics & Admissions", description: "Performance, admissions and schedules at a glance" },
  finance: { title: "Finance & Activity", description: "Payments, approvals and what's happening around school." },
};

const LEVELS = [
  { value: "all" as const, label: "All classes" },
  { value: "primary" as const, label: "Primary (Class 1–5)" },
  { value: "secondary" as const, label: "Secondary (Class 6–10)" },
];

const METHODS = [
  { value: "all" as const, label: "All methods" },
  ...(["Cash", "Bank", "eSewa", "Khalti", "Fonepay", "ConnectIPS"] as const).map((m) => ({ value: m, label: m })),
];

const isView = (v: string | null): v is View => v === "overview" || v === "academics" || v === "finance";
const isRange = (v: string | null): v is TimeRange => v === "week" || v === "month" || v === "year";

function TabFallback() {
  return (
    <div className="grid gap-grid md:grid-cols-2 xl:grid-cols-3" aria-hidden>
      {Array.from({ length: 6 }, (_, i) => (
        <Card key={i} className="h-64 p-card">
          <Skeleton className="h-5 w-40 rounded-pill" />
          <Skeleton className="mt-6 h-36 w-full rounded-tile" />
        </Card>
      ))}
    </div>
  );
}

/**
 * Admin home: one page, three lazily loaded views (Overview / Academics /
 * Finance) in an animated segmented control, synced to ?view= and ?range=.
 */
export function DashboardPage() {
  const { user, hasPermission } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [level, setLevel] = useState<ClassLevel>("all");
  const [method, setMethod] = useState<MethodFilter>("all");

  // Roles without school-wide fee access don't get the Finance view.
  const { meets } = usePermissions();
  const views = VIEWS.filter((v) => v.value !== "finance" || meets({ permission: "fees.view", level: "school" }));
  const asked = params.get("view");
  const view: View = isView(asked) && views.some((v) => v.value === asked) ? asked : "overview";
  const range: TimeRange = isRange(params.get("range")) ? (params.get("range") as TimeRange) : "week";

  const update = (patch: Record<string, string>) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      Object.entries(patch).forEach(([k, v]) => next.set(k, v));
      return next;
    }, { replace: true });

  // Accountants get the finance overview as their home page.
  const roles = user?.roles ?? [];
  if (roles.includes("Accountant") && !roles.includes("Principal")) return <BillingPage />;

  const exportView = () => {
    if (view === "academics") {
      const rows = qc.getQueryData<ClassPerformance[]>(dashboardKeys.classPerformance()) ?? [];
      downloadCsv(`class-performance-${range}`, ["Class", "Average %", "Results pending"], rows.map((r) => [r.className, r.averagePct, r.resultsPending ? "yes" : "no"]));
    } else {
      const rows = qc.getQueryData<Payment[]>(dashboardKeys.payments()) ?? [];
      downloadCsv(
        `recent-payments-${range}`,
        ["Receipt No.", "Student", "Method", "Amount", "Time"],
        rows.filter((p) => method === "all" || p.method === method).map((p) => [p.receiptNo, p.studentName, p.method, formatNPR(p.amount), formatTime(p.paidAt, { pad: true })]),
      );
    }
    toast.success("Export downloaded.");
  };

  const filterMenu =
    view === "academics" ? (
      <Dropdown
        label="Classes"
        value={level}
        items={LEVELS}
        onSelect={setLevel}
        trigger={
          <Button variant="outline" size="lg" shape="pill">
            <Filter aria-hidden />
            Filter
          </Button>
        }
      />
    ) : (
      <Dropdown
        label="Payment method"
        value={method}
        items={METHODS}
        onSelect={setMethod}
        trigger={
          <Button variant="outline" size="lg" shape="pill">
            <Filter aria-hidden />
            Filter
          </Button>
        }
      />
    );

  const actions =
    view === "overview" ? (
      <>
        {hasPermission("student.create") && (
          <Button size="lg" shape="pill" onClick={() => navigate("/students/new")}>
            <Plus aria-hidden />
            Add Student
          </Button>
        )}
        <Button permission="students.create" variant="outline-primary" size="lg" shape="pill" onClick={() => toast.info("Bulk CSV import is coming soon.")}>
          <CloudUpload aria-hidden />
          Import Data
        </Button>
      </>
    ) : (
      <>
        <RangeTabs value={range} onChange={(r) => update({ range: r })} size="md" label="Dashboard time range" />
        <span aria-hidden className="hidden h-8 w-px bg-border sm:block" />
        {filterMenu}
        <Button permission="dashboard.export" variant="outline" size="lg" shape="pill" onClick={exportView}>
          <Upload aria-hidden />
          Export
        </Button>
      </>
    );

  return (
    <div className="space-y-6">
      <PageHeader size="display" title={HEADER[view].title} description={HEADER[view].description} actions={actions} />

      <SegmentedControl options={views} value={view} onChange={(v) => update({ view: v })} size="md" variant="surface" ariaLabel="Dashboard view" />

      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={view} variants={panelSwap} initial="hidden" animate="show" exit="exit">
          <Suspense fallback={<TabFallback />}>
            {view === "overview" && <OverviewTab />}
            {view === "academics" && <AcademicsTab range={range} onRangeChange={(r) => update({ range: r })} level={level} />}
            {view === "finance" && <FinanceTab range={range} method={method} />}
          </Suspense>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
