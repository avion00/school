/**
 * Sunrise Academy's settings as the demo starts: only what differs from the
 * schema defaults, plus a little history.
 */
import type { SettingsPatch } from "@/lib/settings/schema";
import { localise, seedProfile } from "@/mocks/schools";
import type { IntegrationSetting, SettingHistoryEntry, SettingsState } from "@/types/settings";

const secret = (updatedAt: string) => ({ set: true, updatedAt });

const integration = (patch: Partial<IntegrationSetting>): IntegrationSetting => ({
  enabled: false,
  fields: {},
  secrets: {},
  mode: "test",
  status: "off",
  message: null,
  lastTestedAt: null,
  lastUsedAt: null,
  ...patch,
});

const school: SettingsPatch = {
  "setup.regionalConfirmed": true,

  "school.name": "Sunrise Academy",
  "school.nameNe": "सनराइज एकेडेमी",
  "school.shortName": "Sunrise",
  "school.motto": "Learn • Grow • Excel",
  "school.code": "270110045",
  "school.registrationNo": "1245/2061",
  "school.panNo": "301245987",
  "school.establishedYear": "2004",
  "school.district": "Lalitpur",
  "school.municipality": "Lalitpur Metropolitan City",
  "school.ward": "3",
  "school.street": "Pulchowk",
  "school.mapLink": "https://maps.google.com/?q=Pulchowk,Lalitpur",
  "school.phone": "+977 1-5540123",
  "school.altPhone": "9851012345",
  "school.email": "info@sunrise.edu.np",
  "school.website": "www.sunrise.edu.np",
  "school.principalName": "Dr. Ramesh Sharma",
  "letterhead.signatures": [
    { role: "Principal", name: "Dr. Ramesh Sharma" },
    { role: "Exam Coordinator", name: "" },
    { role: "Class Teacher", name: "" },
    { role: "Accountant", name: "" },
  ],
  "letterhead.footer": "",

  "academic.years": [
    {
      id: "ay-2025",
      name: "2025–26",
      start: "2025-04-01",
      end: "2026-03-31",
      status: "current",
      terms: [
        { id: "t1", name: "Term 1", start: "2025-04-01", end: "2025-07-31" },
        { id: "t2", name: "Term 2", start: "2025-08-01", end: "2025-11-30" },
        { id: "t3", name: "Term 3", start: "2025-12-01", end: "2026-03-31" },
      ],
    },
    {
      id: "ay-2024",
      name: "2024–25",
      start: "2024-04-01",
      end: "2025-03-31",
      status: "archived",
      terms: [
        { id: "t1", name: "Term 1", start: "2024-04-01", end: "2024-07-31" },
        { id: "t2", name: "Term 2", start: "2024-08-01", end: "2024-11-30" },
        { id: "t3", name: "Term 3", start: "2024-12-01", end: "2025-03-31" },
      ],
    },
  ],
  "academic.shifts": [
    { id: "morning", name: "Morning shift", from: "07:00", to: "12:00", classes: "Classes 1–5" },
    { id: "day", name: "Day shift", from: "10:00", to: "16:00", classes: "Classes 6–10" },
  ],

  "messaging.senderName": "Sunrise Academy",
  "messaging.smsSenderId": "SUNRISE",
  "messaging.replyTo": "info@sunrise.edu.np",

  "integrations.esewa": integration({ enabled: true, fields: { merchantId: "NP-ES-SUNRISE" }, secrets: { secretKey: secret("2025-08-04T11:00:00") }, mode: "test", status: "connected", lastTestedAt: "2025-11-24T09:12:00", lastUsedAt: "2025-11-26T09:48:00" }),
  "integrations.khalti": integration({ enabled: true, fields: { merchantId: "NP-KH-SUNRISE" }, secrets: { publicKey: secret("2025-08-04T11:05:00"), secretKey: secret("2025-08-04T11:05:00") }, mode: "test", status: "connected", lastTestedAt: "2025-11-24T09:13:00", lastUsedAt: "2025-11-25T16:20:00" }),
  "integrations.fonepay": integration({ enabled: true, fields: { merchantId: "FP-55821" }, secrets: { secretKey: secret("2025-09-12T10:00:00") }, mode: "test", status: "untested", lastUsedAt: "2025-11-21T12:05:00" }),
  "integrations.connectips": integration({ fields: { merchantId: "", appId: "" }, secrets: {} }),
  "integrations.sms": integration({ enabled: true, fields: { provider: "Sparrow SMS", username: "sunriseacademy" }, secrets: { apiToken: secret("2025-07-18T14:00:00") }, mode: "live", status: "connected", lastTestedAt: "2025-11-20T08:00:00", lastUsedAt: "2025-11-26T09:20:00" }),
  "integrations.email": integration({ enabled: true, fields: { host: "smtp.sunrise.edu.np", port: "587", username: "mailer@sunrise.edu.np", from: "info@sunrise.edu.np" }, secrets: { password: secret("2025-07-18T14:10:00") }, mode: "live", status: "connected", lastTestedAt: "2025-11-20T08:02:00", lastUsedAt: "2025-11-25T17:40:00" }),
  "integrations.calendar": integration({ enabled: true, fields: { token: "sr-8f2k41" }, status: "connected", mode: "live", lastUsedAt: "2025-11-26T06:00:00" }),
  "integrations.backup": integration({ fields: { provider: "Cloud storage", bucket: "" } }),

  "data.consents": [
    { id: "c1", parent: "Hari Thapa", student: "Aarav Thapa", consent: "photos", given: true, at: "2025-04-18T10:00:00" },
    { id: "c2", parent: "Sunita Karki", student: "Prisha Karki", consent: "photos", given: false, at: "2025-04-18T10:12:00" },
    { id: "c3", parent: "Dipak Shrestha", student: "Anish Shrestha", consent: "messages", given: true, at: "2025-04-20T09:30:00" },
    { id: "c4", parent: "Mina Gurung", student: "Sanjana Gurung", consent: "data-sharing", given: false, at: "2025-05-02T15:45:00" },
    { id: "c5", parent: "Ramesh Adhikari", student: "Nisha Adhikari", consent: "messages", given: true, at: "2025-05-04T11:00:00" },
  ],
  "data.deletionRequests": [
    { id: "d1", requester: "Sunita Karki", about: "Photos of Prisha Karki", requestedAt: "2025-11-18T14:00:00", status: "pending" },
    { id: "d2", requester: "Bikash Rai", about: "Old guardian phone number", requestedAt: "2025-10-30T09:00:00", status: "completed" },
  ],
  "system.supportEmail": "it@sunrise.edu.np",
  "system.supportPhone": "01-5540199",
};

/** A plain initials emblem, so each school's logo is its own. */
function emblem(initials: string, colour: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${colour}"/><text x="32" y="41" font-family="Arial, sans-serif" font-size="26" font-weight="700" text-anchor="middle" fill="#ffffff">${initials}</text></svg>`;
  return `data:image/svg+xml;base64,${btoa(svg)}`;
}

/** How the other demo schools differ from the design school. */
const IDENTITY: Record<string, SettingsPatch> = {
  h: {
    "school.nameNe": "हिमालयन माध्यमिक विद्यालय", "school.motto": "Rise Higher", "school.code": "400210077", "school.registrationNo": "877/2068", "school.panNo": "605812340",
    "school.establishedYear": "2011", "school.district": "Kaski", "school.municipality": "Pokhara Metropolitan City", "school.ward": "8", "school.street": "Srijana Chowk",
    "school.phone": "+977 61-520145", "school.altPhone": "9856012345", "school.logo": emblem("HS", "#1d4ed8"), "appearance.primaryColor": "#1d4ed8",
    "regional.calendar": "bs", "regional.language": "ne",
  },
  e: {
    "school.nameNe": "एभरेस्ट इंग्लिस स्कूल", "school.motto": "Aim for the Summit", "school.code": "050430012", "school.registrationNo": "342/2072", "school.panNo": "609774512",
    "school.establishedYear": "2015", "school.district": "Morang", "school.municipality": "Biratnagar Metropolitan City", "school.ward": "5", "school.street": "Traffic Chowk",
    "school.phone": "+977 21-470332", "school.altPhone": "9852012345", "school.logo": emblem("EE", "#9a3412"), "appearance.primaryColor": "#9a3412",
  },
};

/** The school's own values: the design school's, or its identity laid over them. */
function schoolValues(): Record<string, unknown> {
  const p = seedProfile();
  if (p.pinned) return structuredClone(school) as Record<string, unknown>;
  // A new school: only who it is and a copy of the platform's templates. Its setup checklist starts empty.
  if (p.templates) {
    const { settings, backupPolicy } = structuredClone(p.templates);
    return {
      "academic.years": structuredClone(school["academic.years"]),
      "academic.shifts": structuredClone(school["academic.shifts"]),
      ...settings,
      "school.name": p.schoolName,
      "school.shortName": p.shortName,
      "school.email": p.principal.email,
      "messaging.senderName": p.schoolName,
      "messaging.smsSenderId": p.shortName.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 11).padEnd(3, "X"),
      "data.autoBackup": backupPolicy.auto,
      "data.backupTime": backupPolicy.time,
      "data.backupKeep": backupPolicy.keep,
    };
  }
  const base = localise(structuredClone(school)) as Record<string, unknown>;
  const slug = p.domain.split(".")[0];
  const connected = structuredClone(base["integrations.sms"]) as IntegrationSetting;
  const fields = (key: string, patch: Record<string, string>) => ({ ...(base[key] as IntegrationSetting), fields: { ...(base[key] as IntegrationSetting).fields, ...patch } });
  return {
    ...base,
    "school.name": p.schoolName,
    "school.shortName": p.shortName,
    "school.mapLink": "",
    "school.email": `info@${p.domain}`,
    "school.website": `www.${p.domain}`,
    "school.principalName": p.principal.name,
    "messaging.senderName": p.schoolName,
    "messaging.smsSenderId": p.shortName.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 11),
    "messaging.replyTo": `info@${p.domain}`,
    "integrations.esewa": fields("integrations.esewa", { merchantId: `NP-ES-${slug.toUpperCase()}` }),
    "integrations.khalti": fields("integrations.khalti", { merchantId: `NP-KH-${slug.toUpperCase()}` }),
    "integrations.fonepay": fields("integrations.fonepay", { merchantId: `FP-${p.tag.charCodeAt(0)}041` }),
    "integrations.sms": { ...connected, fields: { ...connected.fields, username: slug } },
    "integrations.calendar": fields("integrations.calendar", { token: `${slug.slice(0, 2)}-${p.tag.charCodeAt(0)}k19` }),
    "data.consents": [],
    "data.deletionRequests": [],
    "system.supportEmail": `it@${p.domain}`,
    "system.supportPhone": "01-4000000",
    ...(IDENTITY[p.tag] ?? {}),
  };
}

export function seedSettingsState(): SettingsState {
  const all = ["language", "calendar", "mode", "fontSize", "density", "homePage", "quietHours"];
  const p = seedProfile();
  const head = p.principal;
  return {
    school: schoolValues(),
    role: {
      "school-admin": { "roles.personalise": all },
      principal: { "roles.personalise": all },
      accountant: { "roles.personalise": ["mode", "fontSize", "density", "homePage"] },
      "exam-coordinator": { "roles.personalise": ["mode", "fontSize", "density", "homePage"] },
      "class-teacher": { "roles.personalise": ["mode"] },
      teacher: { "roles.personalise": ["mode"] },
      staff: { "roles.personalise": ["mode"] },
      student: { "roles.personalise": ["mode"] },
      parent: { "roles.personalise": [] },
    },
    user: {
      [head.id]: {
        "profile.fullName": head.name, "profile.displayName": head.name.replace(/^Dr\.\s*/, "").split(" ")[0], "profile.designation": p.empty ? "School Admin" : "Principal",
        "profile.email": head.email, "profile.phone": p.pinned ? "9851012345" : "",
      },
    },
  };
}

export function seedSettingsHistory(): SettingHistoryEntry[] {
  if (seedProfile().empty) return [];
  const principal = { id: seedProfile().principal.id, name: seedProfile().principal.name, role: "school-admin" };
  return localise<SettingHistoryEntry[]>([
    { id: "set-seed-1", at: "2025-07-18T14:00:00", section: "integrations", actor: principal, change: null, action: "key-changed", label: "SMS gateway", before: "", after: "Key changed", revertable: false },
    { id: "set-seed-2", at: "2025-11-12T10:05:00", section: "messaging", actor: principal, change: { key: "messaging.fallbackHours", level: "school", target: null, before: 4, after: undefined }, action: "changed", label: "SMS fallback after", before: "4", after: "2", revertable: true },
    ...(seedProfile().pinned
      ? [{ id: "set-seed-3", at: "2025-11-20T15:30:00", section: "school-profile" as const, actor: principal, change: { key: "school.motto" as const, level: "school" as const, target: null, before: "Knowledge is light", after: "Learn • Grow • Excel" }, action: "changed", label: "Motto", before: "Knowledge is light", after: "Learn • Grow • Excel", revertable: true }]
      : []),
  ]);
}

/** Demo placeholders for secrets. Real keys live only on the server. */
export const SEED_SECRETS: Record<string, string> = {
  "integrations.esewa.secretKey": "demo-esewa-secret-8gBm4f2A",
  "integrations.khalti.publicKey": "demo-khalti-public-5c1e77d0",
  "integrations.khalti.secretKey": "demo-khalti-secret-a91bb2c4",
  "integrations.fonepay.secretKey": "demo-fonepay-secret-771aa0e9",
  "integrations.sms.apiToken": "demo-sms-token-v2-93kd02",
  "integrations.email.password": "demo-smtp-password",
};
