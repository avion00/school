/**
 * What every Platform Settings page shares: the access check, the search over
 * platform settings, the "Review Changes (n)" button with its drawer, and the
 * bar that appears while drafts are waiting.
 */
import { useState, type ReactNode } from "react";
import { CalendarClock, Lock } from "lucide-react";

import { PageHeader } from "@/components/layout/PageHeader";
import { SettingsSearchBox } from "@/components/settings/module/SettingsSearch";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/EmptyState";
import { UnsavedChangesBar } from "@/components/ui/UnsavedChangesBar";
import { usePlatformCan } from "@/components/platform/usePlatformCan";
import { discardDrafts, pendingDraftCount, scheduledChanges } from "@/services/platform/platformSettingsService";

import { ReviewContext, useOpenReview, usePlatformSettingsSearch } from "./reviewContext";
import { ReviewChangesDrawer } from "./ReviewChanges";
import { usePlatformSettingsVersion } from "./usePlatformSettings";

export function PlatformSearchBox({ size, className }: { size?: "md" | "lg"; className?: string }) {
  const find = usePlatformSettingsSearch();
  return <SettingsSearchBox find={find} size={size} className={className} placeholder={size === "lg" ? "Search settings… e.g. 'password', 'SMS', 'domain'" : "Search platform settings…"} />;
}

/** "Review Changes (n)", shown while drafts wait. */
export function ReviewButton({ size = "default" }: { size?: "default" | "sm" }) {
  usePlatformSettingsVersion();
  const open = useOpenReview();
  const count = pendingDraftCount();
  const scheduled = scheduledChanges().length;
  if (count) {
    return (
      <Button shape="pill" size={size} onClick={open}>
        Review Changes ({count})
      </Button>
    );
  }
  // Nothing waiting for review, but changes are queued: keep them one click away.
  if (!scheduled) return null;
  return (
    <Button shape="pill" variant="outline" size={size} onClick={open}>
      <CalendarClock aria-hidden />
      Scheduled ({scheduled})
    </Button>
  );
}

export function PlatformSettingsShell({ children }: { children: ReactNode }) {
  usePlatformSettingsVersion();
  const canView = usePlatformCan("platform.settings.view");
  const [open, setOpen] = useState(false);
  const count = pendingDraftCount();
  if (!canView) {
    return (
      <div className="space-y-grid">
        <PageHeader title="Platform Settings" />
        <Card>
          <EmptyState icon={Lock} title="You don't have access to platform settings" description="Ask a Platform Super Admin for access." />
        </Card>
      </div>
    );
  }
  return (
    <ReviewContext.Provider value={() => setOpen(true)}>
      {children}
      <UnsavedChangesBar
        visible={count > 0 && !open}
        onDiscard={() => discardDrafts()}
        onSave={() => setOpen(true)}
        saveLabel="Review changes"
        message={`${count} ${count === 1 ? "change" : "changes"} waiting for review`}
      />
      <ReviewChangesDrawer open={open} onOpenChange={setOpen} />
    </ReviewContext.Provider>
  );
}
