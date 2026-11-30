import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Bell, Clock, MonitorSmartphone, RotateCcw, Save, Settings2, ShieldCheck, TreePalm } from "lucide-react";
import { toast } from "sonner";

import {
  AutomaticActionsCard,
  GeneralCard,
  HolidaysCard,
  LateAbsentCard,
  MethodsCard,
  NotificationsCard,
  PermissionsCard,
  RulesRecommendationCard,
  SchoolHoursCard,
  type RulesPatch,
} from "@/components/attendance/rules/RulesCards";
import { PageHeader } from "@/components/layout/PageHeader";
import { SettingsLayout, type SettingsSection } from "@/components/layout/SettingsLayout";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { ErrorState } from "@/components/ui/EmptyState";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { UnsavedChangesBar } from "@/components/ui/UnsavedChangesBar";
import { useAttendanceRules, useResetRules, useSaveRules } from "@/hooks/attendance/useAttendance";
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard";
import { useUrlState } from "@/hooks/useUrlState";
import { formatTime, validateHours } from "@/lib/attendance";
import type { AttendanceRules } from "@/types/attendance";
import { useDraftSnapshot } from "@/hooks/useDraftSnapshot";

type Section = "general" | "school-hours" | "methods" | "late-absent" | "holidays" | "notifications" | "permissions";

const SECTIONS: SettingsSection<Section>[] = [
  { id: "general", label: "General", icon: Settings2 },
  { id: "school-hours", label: "School Hours", icon: Clock },
  { id: "methods", label: "Methods & Devices", icon: MonitorSmartphone },
  { id: "late-absent", label: "Late & Absent Rules", icon: AlertTriangle },
  { id: "holidays", label: "Holidays", icon: TreePalm },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "permissions", label: "Permissions", icon: ShieldCheck },
];

/** Attendance › Rules & Settings (design image 8). The section lives in `?section=`. */
export function AttendanceRulesPage() {
  const [state, update] = useUrlState({ section: "school-hours" });
  const section = (SECTIONS.some((s) => s.id === state.section) ? state.section : "school-hours") as Section;
  const saved = useAttendanceRules();
  const save = useSaveRules();
  const reset = useResetRules();
  const [draft, setDraft] = useState<AttendanceRules | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [flash, setFlash] = useState(0);

  // Start editing from the saved rules (and again after a save or reset).
  useEffect(() => {
    if (saved.data && !draft) setDraft(structuredClone(saved.data));
  }, [saved.data, draft]);

  const dirty = useMemo(() => Boolean(draft && saved.data && JSON.stringify(draft) !== JSON.stringify(saved.data)), [draft, saved.data]);
  useDraftSnapshot("attendance-rules", dirty ? draft : null, setDraft, !!saved.data);
  const errors = draft ? validateHours(draft.hours) : {};
  const invalid = Object.keys(errors).length > 0;
  const { blocker } = useUnsavedChangesGuard(dirty);

  const patch: RulesPatch = (fn) => setDraft((d) => (d ? fn(d) : d));

  const onSave = () => {
    if (!draft || !dirty) return;
    if (invalid) {
      toast.error("Fix the school hours first — the times must follow each other.");
      update({ section: "school-hours" });
      return;
    }
    save.mutate(draft, {
      onSuccess: (r) => {
        if (r) setDraft(structuredClone(r));
        toast.success("Rules saved.", { description: "Today's records and the at-risk list were re-checked with the new rules." });
      },
      onError: () => toast.error("Couldn't save the rules."),
    });
  };

  const onReset = () =>
    reset.mutate(undefined, {
      onSuccess: (r) => {
        if (r) setDraft(structuredClone(r));
        toast.success("Rules reset to the defaults.");
      },
      onError: () => toast.error("Couldn't reset the rules."),
    });

  const applyRecommendation = (p: Partial<AttendanceRules["hours"]>) => {
    patch((r) => ({ ...r, hours: { ...r.hours, ...p } }));
    setFlash((n) => n + 1);
    if (section !== "school-hours") update({ section: "school-hours" });
    toast.success(p.lateAfter ? `Late cut-off moved to ${formatTime(p.lateAfter)}.` : "Recommendation applied.", { description: "Save Changes to make it official." });
  };

  if (saved.isPending || (!draft && !saved.isError)) return <PageSkeleton variant="form" />;

  return (
    <div className="space-y-6 pb-20">
      <PageHeader
        size="display"
        breadcrumbs={[{ label: "Attendance", to: "/attendance" }, { label: "Rules" }]}
        title="Rules & Settings"
        description="Set it once — attendance runs automatically every day."
        actions={
          <>
            <Button variant="outline-primary" size="lg" shape="pill" onClick={() => setConfirmReset(true)} loading={reset.isPending} disabled={!draft}>
              <RotateCcw aria-hidden />
              Reset to Default
            </Button>
            <Button size="lg" shape="pill" onClick={onSave} loading={save.isPending} disabled={!dirty}>
              <Save aria-hidden />
              Save Changes
            </Button>
          </>
        }
      />

      {saved.isError || !draft ? (
        <Card className="p-card">
          <ErrorState onRetry={() => void saved.refetch()} />
        </Card>
      ) : (
        <SettingsLayout sections={SECTIONS} active={section} onChange={(s) => update({ section: s })} label="Attendance settings">
          {section === "school-hours" && (
            <>
              <SchoolHoursCard rules={draft} patch={patch} errors={errors} flash={flash} />
              <div className="grid gap-grid 2xl:grid-cols-2">
                <MethodsCard rules={draft} patch={patch} />
                <AutomaticActionsCard rules={draft} patch={patch} onConfigure={() => update({ section: "late-absent" })} />
              </div>
              <div className="grid gap-grid 2xl:grid-cols-2">
                <HolidaysCard />
                <RulesRecommendationCard onApply={applyRecommendation} />
              </div>
            </>
          )}
          {section === "general" && <GeneralCard rules={draft} patch={patch} />}
          {section === "methods" && <MethodsCard rules={draft} patch={patch} />}
          {section === "late-absent" && (
            <>
              <LateAbsentCard rules={draft} patch={patch} />
              <AutomaticActionsCard rules={draft} patch={patch} />
            </>
          )}
          {section === "holidays" && <HolidaysCard limit={12} />}
          {section === "notifications" && <NotificationsCard rules={draft} patch={patch} />}
          {section === "permissions" && <PermissionsCard rules={draft} patch={patch} />}
        </SettingsLayout>
      )}

      <UnsavedChangesBar visible={dirty} onDiscard={() => saved.data && setDraft(structuredClone(saved.data))} onSave={onSave} saving={save.isPending} />
      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        variant="danger"
        title="Reset all attendance rules?"
        description="School hours, methods, automatic actions and thresholds go back to the defaults. Today's records are re-checked."
        confirmLabel="Reset"
        onConfirm={() => {
          setConfirmReset(false);
          onReset();
        }}
      />
      <ConfirmDialog
        open={blocker.state === "blocked"}
        onOpenChange={(o) => !o && blocker.state === "blocked" && blocker.reset()}
        variant="danger"
        title="Leave without saving?"
        description="Your rule changes will be lost."
        confirmLabel="Leave"
        cancelLabel="Stay"
        onConfirm={() => blocker.state === "blocked" && blocker.proceed()}
      />
    </div>
  );
}
