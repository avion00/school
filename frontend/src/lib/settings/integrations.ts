/**
 * What each integration needs, and the mock rules a connection test follows.
 */
import type { IntegrationId, IntegrationSetting } from "@/types/settings";

import type { SettingKey } from "./schema";

export interface IntegrationInfo {
  id: IntegrationId;
  key: Extract<SettingKey, `integrations.${IntegrationId}`>;
  name: string;
  group: "payments" | "sms" | "email" | "calendar" | "backup";
  description: string;
  fields: { id: string; label: string; placeholder?: string; required?: boolean }[];
  secrets: { id: string; label: string }[];
  /** Has separate test and live keys. */
  modes?: boolean;
}

const info = (id: IntegrationId, name: string, group: IntegrationInfo["group"], description: string, rest: Pick<IntegrationInfo, "fields" | "secrets" | "modes">): IntegrationInfo => ({
  id,
  key: `integrations.${id}`,
  name,
  group,
  description,
  ...rest,
});

const merchant = { id: "merchantId", label: "Merchant ID", required: true };

export const INTEGRATIONS: IntegrationInfo[] = [
  info("esewa", "eSewa", "payments", "Wallet payments for fees.", { modes: true, fields: [merchant], secrets: [{ id: "secretKey", label: "Secret key" }] }),
  info("khalti", "Khalti", "payments", "Wallet payments for fees.", { modes: true, fields: [merchant], secrets: [{ id: "publicKey", label: "Public key" }, { id: "secretKey", label: "Secret key" }] }),
  info("fonepay", "Fonepay", "payments", "QR payments at the counter and in the app.", { modes: true, fields: [merchant], secrets: [{ id: "secretKey", label: "Secret key" }] }),
  info("connectips", "ConnectIPS", "payments", "Bank transfers.", { modes: true, fields: [merchant, { id: "appId", label: "App ID", required: true }], secrets: [{ id: "password", label: "App password" }] }),
  info("sms", "SMS gateway", "sms", "Sends the school's SMS.", { fields: [{ id: "provider", label: "Provider", required: true }, { id: "username", label: "Username", required: true }], secrets: [{ id: "apiToken", label: "API token" }] }),
  info("email", "Email (SMTP)", "email", "Sends the school's email.", {
    fields: [
      { id: "host", label: "SMTP host", placeholder: "smtp.school.edu.np", required: true },
      { id: "port", label: "Port", placeholder: "587", required: true },
      { id: "username", label: "User", required: true },
      { id: "from", label: "From address", required: true },
    ],
    secrets: [{ id: "password", label: "Password" }],
  }),
  info("calendar", "Calendar sync", "calendar", "A private iCal feed of the school calendar.", { fields: [], secrets: [] }),
  info("backup", "Backup storage", "backup", "Off-site copies of backups.", { fields: [{ id: "provider", label: "Provider", required: true }, { id: "bucket", label: "Folder or bucket", required: true }], secrets: [{ id: "accessKey", label: "Access key" }] }),
];

export const integrationInfo = (id: IntegrationId) => INTEGRATIONS.find((i) => i.id === id)!;

export interface TestResult {
  ok: boolean;
  message: string;
}

/**
 * The mock connection test. `secrets` answers whether each secret is saved;
 * the values themselves are checked only by the real provider.
 */
export function testIntegration(info: IntegrationInfo, setting: IntegrationSetting, secrets: Record<string, string | null>): TestResult {
  const fail = (message: string): TestResult => ({ ok: false, message });
  if (!setting.enabled) return fail("This integration is switched off.");
  const missing = info.fields.find((f) => f.required && !setting.fields[f.id]?.trim());
  if (missing) return fail(`${missing.label} is missing.`);
  const noSecret = info.secrets.find((s) => !setting.secrets[s.id]?.set);
  if (noSecret) return fail(`No ${noSecret.label.toLowerCase()} is saved.`);
  if (info.id === "email" && !/^(25|465|587|2525)$/.test(setting.fields.port ?? "")) return fail("The mail server didn't answer on that port. Use 587 or 465.");
  if (Object.values(setting.fields).some((v) => /fail|invalid|wrong/i.test(v))) return fail("The provider rejected these details (check the spelling).");
  if (info.modes && setting.mode === "live" && Object.values(secrets).some((v) => v?.startsWith("demo-"))) return fail("Live mode needs a live key; the saved key is a test key.");
  return { ok: true, message: `${info.name} answered. ${info.modes ? `Running in ${setting.mode} mode.` : "Connection is working."}` };
}
