/**
 * Review Changes: every draft across sections in one place, grouped by
 * section, with before → after, where it applies and what it does to schools.
 * Apply now, schedule for a date, or discard. Sensitive changes ask for the
 * 2-step code.
 */
import { useMemo, useState } from "react";
import { ArrowRight, CalendarClock, Check, ShieldAlert, Trash2, Undo2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/DateInput";
import { Drawer } from "@/components/ui/drawer";
import { EmptyState } from "@/components/ui/EmptyState";
import { FormField } from "@/components/ui/form-field";
import { StatusChip } from "@/components/ui/StatusChip";
import { TimeSelect } from "@/components/ui/TimeSelect";
import { useCodeGate } from "@/components/platform/useCodeGate";
import { formatDateTime } from "@/lib/format";
import { bySection } from "@/lib/settings/platform/changes";
import { platformSectionInfo } from "@/lib/settings/platform/sections";
import { formatPlatformValue, platformDef, type PlatformSettingDef } from "@/lib/settings/platform/schema";
import { applyDrafts, discardDrafts, reviewItems, rollbackChange, scheduledChanges, type ReviewItem } from "@/services/platform/platformSettingsService";
import { platformNow } from "@/services/platform/platformSettingsStore";

import { PLATFORM_SECTION_ICON } from "./meta";
import { AppliesToBadge } from "./PlatformField";
import { useAfterRender, usePlatformSettingsVersion } from "./usePlatformSettings";

function Item({ item }: { item: ReviewItem }) {
  const def = platformDef(item.key) as PlatformSettingDef;
  return (
    <li className="space-y-2 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-medium text-fg">{def.label}</p>
        <AppliesToBadge def={def} />
        {item.sensitive && (
          <StatusChip tone="warning">
            <ShieldAlert aria-hidden className="h-3 w-3" />
            Needs 2-step
          </StatusChip>
        )}
        <Button variant="ghost" size="xs" className="ml-auto" onClick={() => discardDrafts([item.key])}>
          <Undo2 aria-hidden />
          Discard
        </Button>
      </div>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        <span className="text-fg-muted line-through decoration-fg-muted/50">{formatPlatformValue(item.key, item.before)}</span>
        <ArrowRight aria-label="becomes" className="h-3.5 w-3.5 text-fg-muted" />
        <span className="font-medium text-fg">{formatPlatformValue(item.key, item.after)}</span>
      </p>
      {item.problem ? (
        <p className="text-xs text-danger">{item.problem}</p>
      ) : (
        <div className="text-xs text-fg-muted">
          <p>
            {item.impact.summary}
            {item.applyToExisting && " Existing schools will change too."}
          </p>
          {item.impact.examples.length > 0 && (
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {item.impact.examples.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </li>
  );
}

const NO_ITEMS: ReviewItem[] = [];

const tomorrow = () => {
  const d = new Date(new Date(platformNow()).getTime() + 86_400_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function ReviewChangesDrawer({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const version = usePlatformSettingsVersion();
  const items = useAfterRender(reviewItems, `${version}:${open}`) ?? NO_ITEMS;
  const scheduled = scheduledChanges();
  const groups = useMemo(() => bySection(items), [items]);
  const [scheduling, setScheduling] = useState(false);
  const [date, setDate] = useState(tomorrow);
  const [time, setTime] = useState("09:00");
  const gate = useCodeGate();
  const sensitive = items.filter((i) => i.sensitive).length;
  const invalid = items.some((i) => i.problem);
  const reach = new Set(items.flatMap((i) => i.impact.affected.map((a) => a.schoolId))).size;

  const run = (appliesFrom: string | null) => {
    const go = () => {
      try {
        const done = applyDrafts({ appliesFrom });
        setScheduling(false);
        if (!done.length) return;
        toast.success(appliesFrom ? `${done.length} ${done.length === 1 ? "change" : "changes"} scheduled for ${formatDateTime(appliesFrom)}.` : `${done.length} ${done.length === 1 ? "change" : "changes"} applied.`);
        onOpenChange(false);
      } catch (error) {
        toast.error((error as Error).message);
      }
    };
    if (sensitive) gate.ask(`Apply ${items.length} platform ${items.length === 1 ? "change" : "changes"}, ${sensitive} of them sensitive`, go);
    else go();
  };

  const scheduleAt = date && time ? new Date(`${date}T${time}:00`).toISOString() : null;
  const pastTime = !!scheduleAt && scheduleAt <= platformNow();

  const footer = items.length ? (
    <div className="space-y-3 border-t border-border p-4">
      {scheduling && (
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Date">
            <DateInput value={date} onChange={(e) => setDate(e.target.value)} />
          </FormField>
          <FormField label="Time" error={pastTime ? "Choose a time in the future." : undefined}>
            <TimeSelect aria-label="Time" value={time} onChange={setTime} from="00:00" to="23:30" step={30} />
          </FormField>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" onClick={() => discardDrafts()}>
          <Trash2 aria-hidden />
          Discard all
        </Button>
        <div className="ml-auto flex flex-wrap gap-2">
          {scheduling ? (
            <>
              <Button variant="outline" onClick={() => setScheduling(false)}>
                Cancel
              </Button>
              <Button disabled={invalid || !scheduleAt || pastTime} onClick={() => run(scheduleAt)}>
                <CalendarClock aria-hidden />
                Schedule
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" disabled={invalid} onClick={() => setScheduling(true)}>
                <CalendarClock aria-hidden />
                Schedule…
              </Button>
              <Button disabled={invalid} onClick={() => run(null)}>
                <Check aria-hidden />
                Apply now
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  ) : undefined;

  return (
    <>
      <Drawer
        open={open}
        onOpenChange={onOpenChange}
        title="Review changes"
        description={items.length ? `${items.length} ${items.length === 1 ? "change" : "changes"} waiting${reach ? ` · reaches ${reach} ${reach === 1 ? "school" : "schools"}` : ""}` : "Nothing waiting."}
        footer={footer}
        widthClassName="max-w-2xl"
      >
        <div className="space-y-5 p-5">
          {items.length === 0 && <EmptyState icon={Check} title="No changes waiting" description="Edit any setting and it waits here until you apply or schedule it." />}
          {groups.map(([section, list]) => {
            const Icon = PLATFORM_SECTION_ICON[section];
            return (
              <section key={section} aria-labelledby={`review-${section}`} className="rounded-card border border-border/60 bg-surface p-4 shadow-card">
                <h3 id={`review-${section}`} className="mb-3 flex items-center gap-2 text-sm font-semibold text-fg">
                  <Icon aria-hidden className="h-4 w-4 text-primary" />
                  {platformSectionInfo(section).label}
                </h3>
                <ul className="divide-y divide-border">
                  {list.map((item) => (
                    <Item key={item.key} item={item} />
                  ))}
                </ul>
              </section>
            );
          })}
          {scheduled.length > 0 && (
            <section aria-labelledby="review-scheduled" className="space-y-2">
              <h3 id="review-scheduled" className="text-2xs font-semibold uppercase tracking-wider text-fg-muted">
                Scheduled
              </h3>
              <ul className="divide-y divide-border rounded-card border border-border/60 bg-surface shadow-card">
                {scheduled.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-sm">
                    <StatusChip tone="info">
                      <CalendarClock aria-hidden className="h-3 w-3" />
                      {formatDateTime(c.appliesFrom)}
                    </StatusChip>
                    <span className="font-medium text-fg">{platformDef(c.key).label}</span>
                    <span className="text-fg-muted">
                      {c.beforeText} → {c.afterText}
                    </span>
                    <Button
                      variant="ghost"
                      size="xs"
                      className="ml-auto"
                      onClick={() => {
                        try {
                          rollbackChange(c.id);
                          toast.success("Scheduled change cancelled.");
                        } catch (error) {
                          toast.error((error as Error).message);
                        }
                      }}
                    >
                      Cancel
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </Drawer>
      {gate.dialog}
    </>
  );
}
