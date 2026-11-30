import { useEffect, useState } from "react";
import { Bell, Check, CreditCard, History, Percent, RotateCcw, ScrollText, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";

import { FinancePage } from "@/components/finance/FinancePage";
import {
  ApprovalsSection,
  AuditLogCard,
  GeneralSection,
  LateFeesSection,
  MethodsSection,
  ReceiptsSection,
  RemindersSection,
  type SectionProps,
} from "@/components/finance/settings/SettingsSections";
import { SettingsLayout, type SettingsSection as Section } from "@/components/layout/SettingsLayout";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { UnsavedChangesBar } from "@/components/ui/UnsavedChangesBar";
import { useFinanceSettings, useResetFinanceSettings, useSaveFinanceSettings } from "@/hooks/finance/useFinance";
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard";
import { useUrlState } from "@/hooks/useUrlState";
import { financeService, settingsChanges, settingsProblem } from "@/services/financeService";
import type { AuditArea, FinanceSettings, SettingsSection } from "@/types/finance";
import { useDraftSnapshot } from "@/hooks/useDraftSnapshot";

const SECTIONS: Section<SettingsSection>[] = [
  { id: "general", label: "General", icon: SlidersHorizontal },
  { id: "methods", label: "Payment Methods", icon: CreditCard },
  { id: "late-fees", label: "Late Fees", icon: Percent },
  { id: "reminders", label: "Reminders", icon: Bell },
  { id: "approvals", label: "Approvals", icon: ShieldCheck },
  { id: "receipts", label: "Receipts & Invoices", icon: ScrollText },
  { id: "audit", label: "Audit Log", icon: History },
];

/** Finance › Settings: rules, approvals, numbering and the full history of changes. */
export function FinanceSettingsPage() {
  const [url, setUrl] = useUrlState({ section: "approvals", log: "all" });
  const section: SettingsSection = SECTIONS.some((s) => s.id === url.section) ? (url.section as SettingsSection) : "approvals";
  const query = useFinanceSettings();
  const save = useSaveFinanceSettings();
  const reset = useResetFinanceSettings();
  const [draft, setDraft] = useState<FinanceSettings | null>(null);
  const [asking, setAsking] = useState<"save" | "reset" | null>(null);
  const saved = query.data ?? null;
  const changes = saved && draft ? settingsChanges(saved, draft) : [];
  const dirty = changes.length > 0;
  useDraftSnapshot("finance-settings", dirty ? draft : null, setDraft, !!draft);
  const problem = draft ? settingsProblem(draft) : null;
  const { blocker } = useUnsavedChangesGuard(dirty);

  // Take the stored settings whenever there is nothing of the user's to lose.
  const [loaded, setLoaded] = useState<FinanceSettings | null>(null);
  useEffect(() => {
    if (saved && saved !== loaded) {
      setLoaded(saved);
      setDraft((d) => (d && loaded && settingsChanges(loaded, d).length ? d : structuredClone(saved)));
    }
  }, [saved, loaded]);

  if (!draft) {
    if (query.isError) return <ErrorState onRetry={() => void query.refetch()} retrying={query.isRefetching} />;
    if (query.data === null) return <EmptyState title="No finance settings yet" />;
    return <PageSkeleton variant="form" />;
  }

  const props: SectionProps = { draft, change: (patch) => setDraft((d) => (d ? patch(d) : d)) };
  const next = financeService.nextSequence();
  const askSave = () => {
    if (problem) toast.error(problem);
    else setAsking("save");
  };

  return (
    <FinancePage
      crumbs={[{ label: "Settings" }]}
      title="Finance Settings"
      description="Rules, approvals and a complete history of every change."
      actions={
        <>
          <Button variant="outline-primary" size="lg" shape="pill" onClick={() => setAsking("reset")}>
            <RotateCcw aria-hidden />
            Reset to Default
          </Button>
          <Button size="lg" shape="pill" onClick={askSave} disabled={!dirty} loading={save.isPending}>
            <Check aria-hidden />
            Save Changes
          </Button>
        </>
      }
    >
      <SettingsLayout sections={SECTIONS} active={section} onChange={(id) => setUrl({ section: id })} label="Finance settings sections">
        {section === "general" && <GeneralSection {...props} />}
        {section === "methods" && <MethodsSection {...props} />}
        {section === "late-fees" && <LateFeesSection {...props} />}
        {section === "reminders" && <RemindersSection {...props} />}
        {section === "approvals" && (
          <>
            <ApprovalsSection {...props} />
            <AuditLogCard area="all" onArea={(log) => setUrl({ section: "audit", log })} />
          </>
        )}
        {section === "receipts" && <ReceiptsSection {...props} nextSeq={next.seq} fiscalYear={next.fiscalYear} />}
        {section === "audit" && <AuditLogCard area={url.log as AuditArea | "all"} onArea={(log) => setUrl({ log })} />}
      </SettingsLayout>

      <UnsavedChangesBar visible={dirty} onDiscard={() => saved && setDraft(structuredClone(saved))} onSave={askSave} saving={save.isPending} message={`${changes.length} unsaved ${changes.length === 1 ? "change" : "changes"}`} />

      <ConfirmDialog
        open={asking === "save"}
        onOpenChange={(o) => !o && setAsking(null)}
        icon={Check}
        title="Save these rule changes?"
        description="Each one is written to the audit log."
        confirmLabel="Save Changes"
        loading={save.isPending}
        onConfirm={() =>
          save.mutate(draft, {
            onSuccess: (n) => toast.success(`${n} ${n === 1 ? "change" : "changes"} saved.`),
            onSettled: () => setAsking(null),
          })
        }
      >
        <ul className="max-h-52 space-y-1 overflow-y-auto text-sm text-fg">
          {changes.map((c) => (
            <li key={c.item}>
              <span className="font-medium">{c.item}:</span> {c.before} → {c.after}
            </li>
          ))}
        </ul>
      </ConfirmDialog>
      <ConfirmDialog
        open={asking === "reset"}
        onOpenChange={(o) => !o && setAsking(null)}
        variant="danger"
        title="Reset all finance settings?"
        description="Rules, approvals and numbering formats return to the defaults. Records are not touched."
        confirmLabel="Reset"
        loading={reset.isPending}
        onConfirm={() =>
          reset.mutate(undefined, {
            onSuccess: (n) => {
              toast.success(n ? "Settings reset to default." : "Settings were already the defaults.");
              void query.refetch().then((r) => r.data && setDraft(structuredClone(r.data)));
            },
            onSettled: () => setAsking(null),
          })
        }
      />
      <ConfirmDialog
        open={blocker.state === "blocked"}
        onOpenChange={(o) => !o && blocker.reset?.()}
        variant="danger"
        title="Leave without saving?"
        description="Your changes will be lost."
        confirmLabel="Discard and leave"
        onConfirm={() => blocker.proceed?.()}
      />
    </FinancePage>
  );
}
