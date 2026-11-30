import { describe, expect, it } from "vitest";

import { seedSettingsState } from "@/mocks/settings";
import type { SettingsState } from "@/types/settings";

import { adToBs, bsMonthLength, bsToAd, BS_FIRST_YEAR, BS_LAST_YEAR, toAsciiDigits, toNepaliDigits } from "../calendar";
import { primaryContrast, readableShade, readsWell } from "../contrast";
import { applyChanges, describeChange, describeValue, diffPatch, revert } from "../diff";
import { canOverride, EMPTY_STATE, resolveSetting } from "../resolve";
import { SETTING_KEYS, settingDef, type SettingKey, type SettingValues } from "../schema";
import { scoreMatch, searchSettings } from "../search";
import { editPermission, SECTIONS } from "../sections";
import { decode, encode } from "../serialize";
import { errorsOnly, letterheadStatus, validateChanges, validateShifts, validateValue, validateYears } from "../validate";

const state: SettingsState = {
  school: { "appearance.mode": "light", "school.name": "Sunrise Academy" },
  role: { teacher: { "appearance.mode": "system", "roles.personalise": ["mode", "language"] }, parent: { "roles.personalise": [] } },
  user: { t1: { "appearance.mode": "dark" }, p1: { "appearance.mode": "dark", "profile.fullName": "Sita Rai" } },
};

const defaults = Object.fromEntries(SETTING_KEYS.map((k) => [k, settingDef(k).default])) as SettingValues;

describe("registry", () => {
  it("has a valid default, label and help for every setting", () => {
    for (const key of SETTING_KEYS) {
      const def = settingDef(key);
      expect(def.label, key).toBeTruthy();
      expect(def.help, key).toBeTruthy();
      // The school name default is a placeholder that passes; actions store nothing.
      expect(validateValue(key, def.default), key).toBeNull();
    }
  });

  it("starts the demo with values that pass their own checks", () => {
    const seed = seedSettingsState();
    for (const bag of [seed.school, ...Object.values(seed.role), ...Object.values(seed.user)]) {
      for (const [key, value] of Object.entries(bag)) expect(validateValue(key as SettingKey, value), key).toBeNull();
    }
  });

  it("puts every setting in a known section", () => {
    const ids = new Set(SECTIONS.map((s) => s.id));
    for (const key of SETTING_KEYS) expect(ids.has(settingDef(key).section), key).toBe(true);
  });

  it("gives every school section an edit permission, accounts none", () => {
    expect(editPermission("regional")).toBe("settings.regional.edit");
    expect(editPermission("integrations")).toBe("settings.integrations.edit");
    expect(editPermission("profile")).toBeNull();
    expect(editPermission("system")).toBe("settings.system.edit");
  });
});

describe("resolution", () => {
  it("prefers the person, then the role, then the school, then the default", () => {
    expect(resolveSetting(state, "appearance.mode", { userId: "t1", roleIds: ["teacher"] })).toMatchObject({ value: "dark", source: "user" });
    expect(resolveSetting(state, "appearance.mode", { userId: "t2", roleIds: ["teacher"] })).toMatchObject({ value: "system", source: "role", roleId: "teacher" });
    expect(resolveSetting(state, "appearance.mode", { userId: "a", roleIds: ["accountant"] })).toMatchObject({ value: "light", source: "school" });
    expect(resolveSetting(EMPTY_STATE, "appearance.mode")).toMatchObject({ value: "light", source: "default" });
  });

  it("ignores a preference the school doesn't allow for the role", () => {
    expect(resolveSetting(state, "appearance.mode", { userId: "p1", roleIds: ["parent"] })).toMatchObject({ value: "light", source: "school" });
    expect(canOverride(state, "appearance.mode", { roleIds: ["parent"] })).toBe(false);
    expect(canOverride(state, "regional.language", { roleIds: ["teacher"] })).toBe(true);
    expect(canOverride(state, "appearance.fontSize", { roleIds: ["teacher"] })).toBe(false);
  });

  it("allows an override when any of the person's roles allows it", () => {
    expect(canOverride(state, "regional.language", { roleIds: ["parent", "teacher"] })).toBe(true);
  });

  it("always lets people change what is only theirs", () => {
    expect(resolveSetting(state, "profile.fullName", { userId: "p1", roleIds: ["parent"] }).value).toBe("Sita Rai");
  });

  it("never lets a person override a school-only setting", () => {
    const s = { ...state, user: { t1: { "school.name": "Other" } } };
    expect(resolveSetting(s, "school.name", { userId: "t1", roleIds: ["teacher"] }).value).toBe("Sunrise Academy");
  });
});

describe("validation", () => {
  it("checks single values", () => {
    expect(validateValue("school.phone", "01-5540123")).toBeNull();
    expect(validateValue("school.phone", "12")).toMatch(/phone/i);
    expect(validateValue("school.panNo", "123")).toMatch(/9 digits/);
    expect(validateValue("messaging.smsSenderId", "has space")).toBeTruthy();
    expect(validateValue("appearance.primaryColor", "green")).toBeTruthy();
    expect(validateValue("regional.languagesEnabled", [])).toMatch(/at least one/);
  });

  const year = { id: "y", name: "2025–26", start: "2025-04-01", end: "2026-03-31", status: "current" as const, terms: [{ id: "t1", name: "Term 1", start: "2025-04-01", end: "2025-07-31" }] };

  it("keeps terms inside the year without overlaps", () => {
    expect(validateYears([year])).toEqual([]);
    expect(validateYears([{ ...year, terms: [{ id: "t1", name: "Term 1", start: "2025-03-01", end: "2025-07-31" }] }])[0]).toMatch(/inside the academic year/);
    expect(validateYears([{ ...year, terms: [...year.terms, { id: "t2", name: "Term 2", start: "2025-07-01", end: "2025-11-30" }] }])[0]).toMatch(/overlaps/);
    expect(validateYears([{ ...year, status: "archived" }])[0]).toMatch(/current/);
  });

  it("wants school hours in order", () => {
    expect(validateShifts([{ name: "Day", from: "10:00", to: "16:00" }])).toEqual([]);
    expect(validateShifts([{ name: "Day", from: "16:00", to: "10:00" }])).toHaveLength(1);
  });

  it("needs an enabled language", () => {
    const issues = validateChanges({ "regional.languagesEnabled": ["en"] }, { ...defaults, "regional.language": "ne" });
    expect(issues.map((i) => i.key)).toContain("regional.language");
  });

  it("refuses a main colour that white text can't be read on", () => {
    expect(readsWell("#1e6b45")).toBe(true);
    for (const preset of ["#1e6b45", "#4338ca", "#1d4ed8", "#0f766e", "#be123c", "#b45309"]) expect(primaryContrast(preset), preset).toBeGreaterThanOrEqual(4.5);
    expect(readsWell("#ffee00")).toBe(false);
    expect(readsWell(readableShade("#ffee00"))).toBe(true);
    expect(errorsOnly(validateChanges({ "appearance.primaryColor": "#ffee00" }, defaults))[0].message).toMatch(/contrast/);
  });

  it("marks the letterhead incomplete without name, logo, address and phone", () => {
    const empty = letterheadStatus({ "school.name": "", "school.logo": null, "school.street": "", "school.municipality": "", "school.district": "", "school.phone": "" });
    expect(empty.missing.map((m) => m.label)).toEqual(["School name", "Logo", "Address", "Phone"]);
    const full = letterheadStatus({ "school.name": "Sunrise", "school.logo": "data:image/png;base64,x", "school.street": "", "school.municipality": "Lalitpur", "school.district": "", "school.phone": "01-5540123" });
    expect(full.complete).toBe(true);
    const issues = validateChanges({ "school.name": "New Name" }, { ...defaults, "school.municipality": "Lalitpur", "school.phone": "01-5540123" });
    expect(errorsOnly(issues)).toEqual([]);
    expect(issues[0]).toMatchObject({ key: "school.logo", severity: "warning" });
  });
});

describe("diff and revert", () => {
  it("lists only real changes and can undo them", () => {
    const changes = diffPatch(state, { "school.name": "Sunrise School", "appearance.mode": "light", "appearance.density": "comfortable" });
    expect(changes).toEqual([{ key: "school.name", level: "school", target: null, before: "Sunrise Academy", after: "Sunrise School" }]);
    const after = applyChanges(state, changes);
    expect(after.school["school.name"]).toBe("Sunrise School");
    expect(state.school["school.name"]).toBe("Sunrise Academy");
    expect(applyChanges(after, changes.map(revert))).toEqual(state);
  });

  it("removes an override when reverting to nothing", () => {
    const changes = diffPatch(state, { "regional.calendar": "bs" });
    const after = applyChanges(state, changes);
    expect("regional.calendar" in applyChanges(after, changes.map(revert)).school).toBe(false);
  });

  it("works per role and per person", () => {
    const changes = diffPatch(state, { "appearance.mode": undefined }, "user", "t1");
    expect(applyChanges(state, changes).user.t1).toEqual({});
  });

  it("says values in plain words and hides secrets", () => {
    expect(describeValue("regional.numberGrouping", "lakh")).toBe("Lakh (4,85,000)");
    expect(describeValue("setup.live", true)).toBe("On");
    expect(describeValue("school.logo", "data:image/png;base64,abc")).toBe("Picture uploaded");
    const esewa = { enabled: true, mode: "test", fields: { merchantId: "EPAYTEST" }, secrets: { secretKey: { set: true, updatedAt: null } }, status: "untested", message: null, lastTestedAt: null, lastUsedAt: null };
    const text = describeValue("integrations.esewa", esewa);
    expect(text).toContain("hidden");
    expect(describeChange({ key: "integrations.esewa", level: "school", target: null, before: esewa, after: { ...esewa, secrets: { secretKey: { set: true, updatedAt: "2026-01-01" } } } }).after).toContain("key changed");
  });
});

describe("backup encoding", () => {
  it("keeps maps, sets, dates and shared objects", () => {
    const invoice = { id: "i1", at: new Date(Date.UTC(2025, 10, 27)) };
    const store = { list: [invoice], byId: new Map([["i1", invoice]]), seen: new Set(["i1"]), nothing: null, get derived() { return 1; } };
    const back = decode<typeof store>(JSON.parse(JSON.stringify(encode(store))));
    expect(back.byId.get("i1")).toBe(back.list[0]);
    expect(back.list[0].at.toISOString()).toBe("2025-11-27T00:00:00.000Z");
    expect(back.seen.has("i1")).toBe(true);
    expect("derived" in back).toBe(false);
  });
});

describe("search", () => {
  it("finds the usual things first", () => {
    expect(searchSettings("logo")[0].field).toBe("school.logo");
    expect(searchSettings("date format")[0].field).toBe("regional.dateFormat");
    expect(searchSettings("font")[0].field).toBe("appearance.fontFamily");
    expect(searchSettings("password").map((r) => r.field)).toContain("security.password");
    expect(searchSettings("SMS").map((r) => r.field)).toContain("messaging.smsSenderId");
    expect(searchSettings("लोगो")[0].field).toBe("school.logo");
    expect(searchSettings("date format")[0].to).toBe("/settings/regional?field=regional.dateFormat");
  });

  it("ranks labels over keywords over help", () => {
    expect(scoreMatch("logo", "Logo")).toBeGreaterThan(scoreMatch("logo", "Letterhead", ["logo"]));
    expect(scoreMatch("logo", "Letterhead", ["logo"])).toBeGreaterThan(scoreMatch("logo", "Letterhead", [], "Where the logo sits"));
    expect(scoreMatch("zzz", "Logo")).toBe(0);
  });

  it("stays inside the sections a person can open", () => {
    const sections = new Set(["profile", "security", "notifications", "preferences"] as const);
    expect(searchSettings("letterhead", { sections })).toEqual([]);
    const found = searchSettings("calendar", { sections, personal: new Set(["regional.calendar"]) });
    expect(found[0].to).toBe("/settings/preferences?field=regional.calendar");
  });
});

describe("AD ↔ BS", () => {
  it("matches known dates", () => {
    expect(adToBs("2025-04-14")).toMatchObject({ year: 2082, month: 0, day: 1, monthName: "Baisakh" });
    expect(adToBs("2025-04-13")).toMatchObject({ year: 2081, month: 11 });
    expect(adToBs("2025-11-27")).toMatchObject({ year: 2082, day: 11, monthName: "Mangsir" });
    expect(adToBs("2013-04-14")).toMatchObject({ year: 2070, month: 0, day: 1 });
    expect(bsToAd(2082, 0, 1)).toBe("2025-04-14");
  });

  it("round-trips every day of the table", () => {
    for (let y = BS_FIRST_YEAR; y <= BS_LAST_YEAR; y++) {
      for (let m = 0; m < 12; m++) {
        for (const d of [1, bsMonthLength(y, m)!]) {
          const iso = bsToAd(y, m, d)!;
          expect(adToBs(iso)).toMatchObject({ year: y, month: m, day: d });
        }
      }
    }
    let day = new Date(Date.UTC(2025, 0, 1));
    for (let i = 0; i < 800; i++) {
      const iso = day.toISOString().slice(0, 10);
      const bs = adToBs(iso)!;
      expect(bsToAd(bs.year, bs.month, bs.day)).toBe(iso);
      day = new Date(day.getTime() + 86_400_000);
    }
  });

  it("covers BS 2070–2095 and refuses what it can't know", () => {
    expect(BS_FIRST_YEAR).toBe(2070);
    expect(BS_LAST_YEAR).toBeGreaterThanOrEqual(2095);
    expect(adToBs("2000-01-01")).toBeNull();
    expect(bsToAd(2082, 0, 33)).toBeNull();
  });

  it("writes Nepali digits", () => {
    expect(toNepaliDigits("Rs 1,245")).toBe("Rs १,२४५");
    expect(toAsciiDigits("२०८२")).toBe("2082");
  });
});
