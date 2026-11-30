/**
 * Integrations: save details and secrets, reveal, test and switch on or off.
 *
 * SECURITY: secrets (gateway keys, SMTP and SMS passwords) must be stored and
 * used only on the backend. Here the frontend holds demo placeholders in memory
 * (services/secretVault); settings keep only "set / not set", and the audit log
 * records "key changed", never a value.
 */
import { scopedService } from "@/services/tenantClient";
import { diffPatch, sameValue } from "@/lib/settings/diff";
import { integrationInfo, testIntegration, type TestResult } from "@/lib/settings/integrations";
import { accessNow, assertCan, sessionCan } from "@/services/accessSession";
import { maskSecret, secretVault } from "@/services/secretVault";
import { canEditKey, SettingsError, settingsRequest } from "@/services/settingsService";
import { commitSettings, getSettingsState, logSettings, schoolSetting } from "@/services/settingsStore";
import { raiseAlert, resolveAlert } from "@/services/systemAutomation";
import type { IntegrationId, IntegrationSetting } from "@/types/settings";
import { emitNotification, resolveNotification } from "@/services/notify";

const read = (id: IntegrationId) => schoolSetting(integrationInfo(id).key);

function requireEdit(id: IntegrationId) {
  if (!canEditKey(integrationInfo(id).key)) throw new SettingsError(`You don't have access to ${integrationInfo(id).name}.`);
}

const write = (id: IntegrationId, next: IntegrationSetting) => commitSettings(diffPatch(getSettingsState(), { [integrationInfo(id).key]: next }), { silent: true });

const log = (id: IntegrationId, action: string, after: string, before = "") => logSettings({ section: "integrations", action, label: integrationInfo(id).name, before, after, revertable: false });

const vaultKey = (id: IntegrationId, secret: string) => `integrations.${id}.${secret}`;

export interface IntegrationSave {
  enabled: boolean;
  mode: IntegrationSetting["mode"];
  fields: Record<string, string>;
  /** Only the secrets being changed. */
  secrets: Record<string, string>;
}

export const integrationService = scopedService({
  save: (id: IntegrationId, input: IntegrationSave) =>
    settingsRequest(() => {
      requireEdit(id);
      const info = integrationInfo(id);
      const before = read(id);
      const secrets = { ...before.secrets };
      const changedKeys: string[] = [];
      for (const [name, value] of Object.entries(input.secrets)) {
        if (!value.trim()) continue;
        secretVault.set(vaultKey(id, name), value.trim());
        secrets[name] = { set: true, updatedAt: accessNow() };
        changedKeys.push(info.secrets.find((s) => s.id === name)?.label ?? name);
      }
      const fields = Object.fromEntries(Object.entries(input.fields).map(([k, v]) => [k, v.trim()]));
      const changed = !sameValue(before.fields, fields) || before.mode !== input.mode || changedKeys.length > 0;
      const next: IntegrationSetting = {
        ...before,
        enabled: input.enabled,
        mode: input.mode,
        fields,
        secrets,
        // New details need a new test.
        status: !input.enabled ? "off" : changed || before.status === "off" ? "untested" : before.status,
        message: changed ? null : before.message,
      };
      write(id, next);
      const notes = [
        before.enabled !== next.enabled ? (next.enabled ? "Switched on" : "Switched off") : null,
        before.mode !== next.mode ? `${next.mode} mode` : null,
        !sameValue(before.fields, next.fields) ? "Details changed" : null,
        changedKeys.length ? `${changedKeys.join(", ")}: key changed` : null,
      ].filter(Boolean);
      if (notes.length) log(id, changedKeys.length ? "key-changed" : "changed", notes.join(" · "));
      if (!next.enabled) resolveAlert(`integration-${id}`);
      return next;
    }),

  /** The saved secret (after the 2-step check in the screen). The reveal is recorded, not the value. */
  reveal: (id: IntegrationId, secret: string) =>
    settingsRequest(() => {
      requireEdit(id);
      const value = secretVault.get(vaultKey(id, secret));
      const label = integrationInfo(id).secrets.find((s) => s.id === secret)?.label ?? secret;
      log(id, "key-revealed", `${label} shown`);
      return value ?? "Not available in this session: enter it again to replace it.";
    }),

  masked: (id: IntegrationId, secret: string) => {
    const value = secretVault.get(vaultKey(id, secret));
    return value ? maskSecret(value) : "•".repeat(12);
  },

  test: (id: IntegrationId) =>
    settingsRequest<TestResult>(() => {
      requireEdit(id);
      const info = integrationInfo(id);
      const setting = read(id);
      const result = testIntegration(info, setting, Object.fromEntries(info.secrets.map((s) => [s.id, secretVault.get(vaultKey(id, s.id))])));
      const now = accessNow();
      write(id, { ...setting, status: !setting.enabled ? "off" : result.ok ? "connected" : "failed", message: result.ok ? null : result.message, lastTestedAt: now, lastUsedAt: result.ok ? now : setting.lastUsedAt });
      log(id, "tested", result.ok ? "Connection test passed" : `Connection test failed: ${result.message}`);
      if (!result.ok && setting.enabled) raiseAlert({ id: `integration-${id}`, tone: "danger", title: `${info.name}: connection test failed`, detail: result.message, to: `/settings/integrations?field=${info.key}` });
      else resolveAlert(`integration-${id}`);
      if (!result.ok && setting.enabled) emitNotification("integration-failing", { id, auto: "Connection test", data: { name: info.name, reason: result.message } });
      else if (result.ok) resolveNotification({ module: "settings", recordId: id, types: ["integration-failing"], outcome: "Working again" });
      return result;
    }),

  regenerateCalendarToken: () =>
    settingsRequest(() => {
      assertCan("settings.integrations.edit");
      const setting = read("calendar");
      const token = `sr-${crypto.randomUUID().slice(0, 8)}`;
      write("calendar", { ...setting, fields: { ...setting.fields, token } });
      log("calendar", "key-changed", "Feed link renewed; the old one stops working");
      return token;
    }),

  /** May this person see any integration at all, and which group? */
  paymentsOnly: () => !sessionCan("settings.integrations.edit") && sessionCan("settings.integrations.payments"),
});
