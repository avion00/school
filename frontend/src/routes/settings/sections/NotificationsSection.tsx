import { Fragment, useRef, type KeyboardEvent } from "react";
import { Bell, BellRing, Moon, X } from "lucide-react";

import { useSession } from "@/components/access/useAccess";
import { DraftBar } from "@/components/settings/module/DraftBar";
import { SectionHeading } from "@/components/settings/module/SectionHeading";
import { SettingRow, SettingsCard } from "@/components/settings/module/SettingRow";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { ruleOf } from "@/lib/notifications/rules";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { TimeSelect } from "@/components/ui/TimeSelect";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useCanPersonalise, useSetting, useSettingsDraft, useSettingsVersion } from "@/hooks/settings/useSettings";
import { channelBlocked, channelsFor, NOTIFY_CHANNELS, NOTIFY_EVENTS, type ChannelLimits } from "@/lib/settings/notifications";
import { accountService } from "@/services/accountService";
import { getSettingsState } from "@/services/settingsStore";
import { resolveValue } from "@/lib/settings/resolve";
import type { NotifyChannel } from "@/types/settings";

const KEYS = ["notifications.matrix", "notifications.quietEnabled", "notifications.quietFrom", "notifications.quietTo", "notifications.digest", "notifications.digestTime", "notifications.muted"] as const;

/** What the school's gateways and the person's roles allow. */
function useChannelLimits(): ChannelLimits {
  const { user } = useSession();
  const smsOn = useSetting("integrations.sms").enabled;
  const emailOn = useSetting("integrations.email").enabled;
  useSettingsVersion();
  const role = [...new Set(user.roles.flatMap((r) => resolveValue(getSettingsState(), "roles.notificationChannels", { roleIds: [r.roleId] })))];
  return { role, smsOn, emailOn };
}

/** My Account › My Notifications: events × channels. */
export function NotificationsSection() {
  const draft = useSettingsDraft("notifications", KEYS, { level: "user" });
  const limits = useChannelLimits();
  const quietAllowed = useCanPersonalise("notifications.quietEnabled");
  const matrix = draft.values["notifications.matrix"];
  const table = useRef<HTMLTableElement>(null);
  const modules = [...new Set(NOTIFY_EVENTS.map((e) => e.module))];

  const toggle = (eventId: string, channel: NotifyChannel, on: boolean) => {
    const current = channelsFor(eventId, matrix, limits);
    const next = NOTIFY_CHANNELS.map((c) => c.id).filter((c) => (c === channel ? on : current.includes(c)));
    draft.set("notifications.matrix", { ...matrix, [eventId]: next });
  };

  // Arrow keys move between the boxes, like a spreadsheet.
  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
    const cell = (e.target as HTMLElement).closest<HTMLElement>("[data-cell]");
    if (!step || !cell) return;
    e.preventDefault();
    const [row, col] = cell.dataset.cell!.split(":").map(Number);
    table.current?.querySelector<HTMLElement>(`[data-cell="${row + step[0]}:${col + step[1]}"] button`)?.focus();
  };

  return (
    <>
      <SectionHeading section="notifications" />
      <div data-setting="notifications.matrix" className="setting-row relative">
        <Card title="What reaches you" icon={BellRing} subtitle="Ticked boxes are the ways you are told">
          <div className="overflow-x-auto">
            <table ref={table} onKeyDown={onKeyDown} className="w-full border-collapse text-sm">
              <caption className="sr-only">Notification channels for each event. Use the arrow keys to move between boxes.</caption>
              <thead>
                <tr className="border-b border-border">
                  <th scope="col" className="py-2 pr-3 text-left font-medium text-fg-muted">
                    Event
                  </th>
                  {NOTIFY_CHANNELS.map((c) => (
                    <th key={c.id} scope="col" className="w-12 px-1 py-2 text-center font-medium text-fg-muted sm:w-20 sm:px-2">
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {modules.map((module) => (
                  <Fragment key={module}>
                    <tr>
                      <th scope="colgroup" colSpan={4} className="pb-1 pt-4 text-left text-2xs font-semibold uppercase tracking-wider text-fg-muted">
                        {module}
                      </th>
                    </tr>
                    {NOTIFY_EVENTS.map((event, row) => {
                      if (event.module !== module) return null;
                      const chosen = channelsFor(event.id, matrix, limits);
                      return (
                        <tr key={event.id} className="border-b border-border/60 last:border-0">
                          <th scope="row" className="py-2 pr-3 text-left font-normal">
                            <span className="block text-fg">{event.label}</span>
                            <span className="block text-xs text-fg-muted">{event.help}</span>
                          </th>
                          {NOTIFY_CHANNELS.map((c, col) => {
                            const why = channelBlocked(c.id, limits);
                            const box = (
                              <Checkbox
                                checked={!why && chosen.includes(c.id)}
                                // aria-disabled keeps the box reachable, so the reason can be read.
                                aria-disabled={why ? true : undefined}
                                aria-label={`${event.label} by ${c.label}${why ? `. Not available: ${why}` : ""}`}
                                onCheckedChange={(on) => !why && toggle(event.id, c.id, on === true)}
                                className={why ? "cursor-not-allowed opacity-40" : undefined}
                              />
                            );
                            return (
                              <td key={c.id} data-cell={`${row}:${col}`} className="px-1 py-2 text-center sm:px-2">
                                {why ? (
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <span className="inline-flex">{box}</span>
                                    </TooltipTrigger>
                                    <TooltipContent>{why}</TooltipContent>
                                  </Tooltip>
                                ) : (
                                  box
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
          {(!limits.smsOn || !limits.emailOn || limits.role.length < NOTIFY_CHANNELS.length) && (
            <ul className="mt-3 space-y-1 text-xs text-fg-muted">
              {NOTIFY_CHANNELS.map((c) => {
                const why = channelBlocked(c.id, limits);
                return why ? (
                  <li key={c.id}>
                    {c.label}: {why}
                  </li>
                ) : null;
              })}
            </ul>
          )}
        </Card>
      </div>

      <SettingsCard title="Quiet hours" icon={Moon}>
        {quietAllowed ? (
          <>
            <SettingRow settingKey="notifications.quietEnabled" inline>
              <Switch checked={draft.values["notifications.quietEnabled"]} onCheckedChange={(on) => draft.set("notifications.quietEnabled", on)} size="md" />
            </SettingRow>
            {draft.values["notifications.quietEnabled"] && (
              <>
                <SettingRow settingKey="notifications.quietFrom" group>
                  <TimeSelect value={draft.values["notifications.quietFrom"]} onChange={(t) => draft.set("notifications.quietFrom", t)} from="00:00" to="23:30" step={30} />
                </SettingRow>
                <SettingRow settingKey="notifications.quietTo" group error={draft.issueFor("notifications.quietTo")?.message}>
                  <TimeSelect value={draft.values["notifications.quietTo"]} onChange={(t) => draft.set("notifications.quietTo", t)} from="00:00" to="23:30" step={30} />
                </SettingRow>
              </>
            )}
          </>
        ) : (
          <p className="text-sm text-fg-muted">Your school sets quiet hours for your role. Messages follow the school's quiet hours.</p>
        )}
      </SettingsCard>

      <SettingsCard title="In the app" icon={Bell}>
        <SettingRow settingKey="notifications.digest" group>
          <SegmentedControl semantics="radio" ariaLabel="Daily digest" value={draft.values["notifications.digest"]} onChange={(v) => draft.set("notifications.digest", v)} options={[{ value: "off", label: "As they happen" }, { value: "daily", label: "Once a day" }]} />
        </SettingRow>
        {draft.values["notifications.digest"] === "daily" && (
          <SettingRow settingKey="notifications.digestTime" group>
            <TimeSelect value={draft.values["notifications.digestTime"]} onChange={(t) => draft.set("notifications.digestTime", t)} from="06:00" to="22:00" step={30} />
          </SettingRow>
        )}
        <SettingRow settingKey="notifications.muted" group stacked>
          {draft.values["notifications.muted"].length ? (
            <ul className="flex flex-wrap gap-2">
              {draft.values["notifications.muted"].map((type) => (
                <li key={type}>
                  <Button size="xs" shape="pill" variant="outline" aria-label={`Unmute ${ruleOf(type)?.label ?? type}`} onClick={() => draft.set("notifications.muted", draft.values["notifications.muted"].filter((t) => t !== type))}>
                    {ruleOf(type)?.label ?? type}
                    <X aria-hidden />
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-fg-muted">Nothing is muted. To mute a kind, open the ⋮ menu on a notification.</p>
          )}
        </SettingRow>
      </SettingsCard>

      <DraftBar draft={draft} successMessage="Notification choices saved." onSaved={() => accountService.linkContact()} />
    </>
  );
}
