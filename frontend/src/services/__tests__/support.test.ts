/** Help & support: the school's help desk, requesters, and platform support across schools. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { isOverdue } from "@/lib/support/meta";
import { switchTenant } from "@/lib/tenancy/context";
import { HIMALAYAN_ID, SUNRISE_ID } from "@/lib/tenancy/ids";
import { installTenancy } from "@/services/platform/accessPolicy";
import { actAsPlatformUser, signOutSession } from "@/services/platform/authSession";
import { platformSupportService, resetSupportStore, supportService } from "@/services/supportService";

async function run<T>(promise: Promise<T>): Promise<T> {
  const settled = promise.then(
    (value) => ({ ok: true as const, value }),
    (error: unknown) => ({ ok: false as const, error }),
  );
  await vi.runAllTimersAsync();
  const result = await settled;
  if (!result.ok) throw result.error;
  return result.value;
}

const INQUIRY = {
  subject: "Grade 6 seats for next year",
  body: "We are moving to Lalitpur in March. Are there seats in Grade 6?",
  category: "admission" as const,
  channel: "phone" as const,
  requester: { id: "", name: "Test Visitor", role: "visitor" as const, phone: "9812345678" },
};

beforeAll(() => {
  vi.useFakeTimers({ now: new Date("2026-12-11T05:00:00Z") });
  installTenancy();
});
beforeEach(() => {
  signOutSession();
  switchTenant(SUNRISE_ID);
});
afterAll(() => {
  vi.useRealTimers();
  switchTenant(SUNRISE_ID);
});

describe("school help desk", () => {
  it("seeds requests from students, parents, teachers and visitors", async () => {
    const rows = await run(supportService.list());
    const roles = new Set(rows.map((r) => r.requester.role));
    for (const role of ["student", "parent", "teacher", "visitor"]) expect(roles.has(role as never)).toBe(true);
    expect(rows.every((r) => r.schoolId === SUNRISE_ID)).toBe(true);
  });

  it("logs a visitor inquiry, replies, and keeps it inside the school", async () => {
    const made = await run(supportService.create(INQUIRY));
    expect(made.number).toMatch(/^HD-\d+$/);
    expect(made.status).toBe("open");

    const replied = await run(supportService.reply(made.id, "Yes — please visit any weekday."));
    expect(replied.status).toBe("in-progress");
    expect(replied.firstResponseAt).not.toBeNull();

    const note = await run(supportService.reply(made.id, "Check seat count first", true));
    const full = await run(supportService.get(note.id));
    expect(full?.messages.at(-1)?.internal).toBe(true);

    switchTenant(HIMALAYAN_ID);
    expect((await run(supportService.list())).some((r) => r.id === made.id)).toBe(false);
  });

  it("refuses a request without a way to reply to a visitor", async () => {
    await expect(run(supportService.create({ ...INQUIRY, requester: { ...INQUIRY.requester, phone: "" } }))).rejects.toThrow(/phone number or email/);
    await expect(run(supportService.create({ ...INQUIRY, body: "short" }))).rejects.toThrow();
  });

  it("only counts a missed first reply as overdue", () => {
    const past = "2026-12-01T00:00:00Z";
    expect(isOverdue({ status: "open", dueAt: past, firstResponseAt: null })).toBe(true);
    expect(isOverdue({ status: "in-progress", dueAt: past, firstResponseAt: past })).toBe(false);
    expect(isOverdue({ status: "resolved", dueAt: past, firstResponseAt: null })).toBe(false);
  });
});

describe("platform support", () => {
  it("sees a request a school escalates, answers it and hands it back", async () => {
    const made = await run(supportService.create({ ...INQUIRY, subject: "Marks page refuses access", category: "technical" }));
    const sent = await run(supportService.escalate(made.id, "Role is right, still blocked."));
    expect(sent.desk).toBe("platform");
    expect(sent.escalated).toBe(true);

    actAsPlatformUser("id-platform-support");
    const rows = await run(platformSupportService.list());
    const row = rows.find((r) => r.id === made.id && r.schoolId === SUNRISE_ID);
    expect(row?.schoolName).toBeTruthy();
    expect(rows.some((r) => r.schoolId === HIMALAYAN_ID)).toBe(true);

    const answered = await run(platformSupportService.reply(SUNRISE_ID, made.id, "Fixed a permissions bug on our side."));
    expect(answered.status).toBe("in-progress");
    const back = await run(platformSupportService.returnToSchool(SUNRISE_ID, made.id, "Fixed."));
    expect(back.desk).toBe("school");
  });

  it("is closed to people who aren't platform staff", async () => {
    await expect(run(platformSupportService.list())).rejects.toThrow(/platform staff/);
  });
});

afterAll(() => resetSupportStore());
