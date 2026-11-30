import { describe, expect, it } from "vitest";

import { currentSchoolId, switchTenant, withTenant } from "@/lib/tenancy/context";
import { HIMALAYAN_ID, SUNRISE_ID } from "@/lib/tenancy/ids";
import { migrateLegacyStorage, VERSION_KEY } from "@/lib/tenancy/migrate";
import { nextSequence, peekSequence, resetSequences, seedSequence } from "@/lib/tenancy/sequences";
import { createTenantStore, tenantMap, tenantState } from "@/lib/tenancy/tenantStore";

/** A Storage holding what it is given. */
function memoryStorage(entries: Record<string, string>): Storage {
  const map = new Map(Object.entries(entries));
  return {
    get length() {
      return map.size;
    },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
  };
}

describe("tenant context and stores", () => {
  it("keeps one partition per school and restores the school after withTenant", () => {
    const store = createTenantStore("test", (id) => ({ id, rows: [] as string[] }));
    const map = tenantMap<string, number>("test-map");
    let loose = "start";
    tenantState("test-loose", { init: (id) => `new ${id}`, save: () => loose, load: (v) => (loose = v) });

    store.get().rows.push("a");
    map.set("k", 1);
    loose = "sunrise value";
    withTenant(HIMALAYAN_ID, () => {
      expect(store.get()).toEqual({ id: HIMALAYAN_ID, rows: [] });
      expect(map.has("k")).toBe(false);
      expect(loose).toBe(`new ${HIMALAYAN_ID}`);
      loose = "himalayan value";
    });
    expect(currentSchoolId()).toBe(SUNRISE_ID);
    expect(loose).toBe("sunrise value");
    expect(store.get().rows).toEqual(["a"]);
    switchTenant(HIMALAYAN_ID);
    expect(loose).toBe("himalayan value");
    switchTenant(SUNRISE_ID);
  });

  it("restores the school when the work throws, and refuses a missing school", () => {
    expect(() => withTenant(HIMALAYAN_ID, () => { throw new Error("boom"); })).toThrow("boom");
    expect(currentSchoolId()).toBe(SUNRISE_ID);
    expect(() => withTenant("", () => 1)).toThrow(/schoolId/);
  });
});

describe("per-school sequences", () => {
  it("counts each school on its own", () => {
    resetSequences();
    expect(nextSequence(SUNRISE_ID, "receipt")).toBe(1);
    expect(nextSequence(SUNRISE_ID, "receipt")).toBe(2);
    expect(nextSequence(HIMALAYAN_ID, "receipt")).toBe(1);
    seedSequence(HIMALAYAN_ID, "receipt", 10);
    seedSequence(HIMALAYAN_ID, "receipt", 5);
    expect(peekSequence(HIMALAYAN_ID, "receipt")).toBe(10);
    expect(() => nextSequence("", "receipt")).toThrow();
  });
});

describe("moving single-school data into Sunrise's namespace", () => {
  const legacy = () =>
    memoryStorage({
      "schoolos-settings-v1": '{"version":1,"state":{"role":{"super-admin":{"x":1}}}}',
      "schoolos-recent-pages:u-principal": '[{"path":"/students"}]',
      "schoolos-teacher-draft": '{"step":2}',
      "schoolos-mock-scenario": "slow",
    });

  it("moves it once, renaming the old role, and leaves device settings alone", () => {
    const storage = legacy();
    const first = migrateLegacyStorage(storage);
    expect(first.moved).toHaveLength(3);
    expect(storage.getItem("sms:sch_sunrise:settings")).toContain('"school-admin"');
    expect(storage.getItem("sms:sch_sunrise:recent-pages:u-principal")).toContain("/students");
    expect(storage.getItem("sms:sch_sunrise:teacher-draft")).toBe('{"step":2}');
    expect(storage.getItem("schoolos-settings-v1")).toBeNull();
    expect(storage.getItem("schoolos-mock-scenario")).toBe("slow");
    expect(storage.getItem(VERSION_KEY)).toBe("1");

    storage.setItem("schoolos-teacher-draft", "later");
    expect(migrateLegacyStorage(storage)).toEqual({ ran: false, moved: [] });
    expect(storage.getItem("sms:sch_sunrise:teacher-draft")).toBe('{"step":2}');
  });

  it("keeps the old copy and tries again when it can't be written", () => {
    const storage = legacy();
    const write = storage.setItem.bind(storage);
    storage.setItem = (k, v) => {
      if (k === "sms:sch_sunrise:teacher-draft") throw new Error("full");
      write(k, v);
    };
    migrateLegacyStorage(storage);
    expect(storage.getItem("schoolos-teacher-draft")).toBe('{"step":2}');
    expect(storage.getItem(VERSION_KEY)).toBeNull();
  });
});
