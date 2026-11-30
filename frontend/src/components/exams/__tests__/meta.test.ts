import { describe, expect, it } from "vitest";

import { classesLabel, formatDuration, formatRange, parseDuration } from "../meta";

describe("exam display helpers", () => {
  it("reads the durations a teacher might type", () => {
    expect(parseDuration("3h")).toBe(180);
    expect(parseDuration("1h 30m")).toBe(90);
    expect(parseDuration("1.5h")).toBe(90);
    expect(parseDuration(" 45m ")).toBe(45);
    expect(parseDuration("90")).toBe(90);
    expect(parseDuration("")).toBeNull();
    expect(parseDuration("soon")).toBeNull();
  });

  it("writes durations the same way they are read", () => {
    for (const minutes of [45, 90, 180]) expect(parseDuration(formatDuration(minutes))).toBe(minutes);
  });

  it("labels date ranges and classes", () => {
    expect(formatRange("2025-12-08", "2025-12-18")).toBe("8–18 Dec");
    expect(formatRange("2025-11-28", "2025-12-04", true)).toBe("28 Nov – 4 Dec 2025");
    expect(classesLabel(["c3", "c1", "c2"])).toBe("Classes 1–3");
    expect(classesLabel(["c6", "c8"])).toBe("Classes 6, 8");
  });
});
