import { describe, expect, it } from "vitest";

import { greetingKey, nowNext } from "@/lib/student/nowNext";

const day = {
  closed: false,
  periods: [
    { id: "assembly", start: "09:00", end: "09:15", type: "assembly" as const },
    { id: "p1", start: "09:15", end: "10:00", type: "class" as const },
    { id: "p2", start: "10:00", end: "10:45", type: "class" as const },
    { id: "break", start: "10:45", end: "11:00", type: "break" as const },
    { id: "p3", start: "11:00", end: "11:45", type: "class" as const },
  ],
};
const at = (hhmm: string) => new Date(`2026-12-13T${hhmm}:00`);

describe("nowNext", () => {
  it("during a period: the lesson, the next one and the time left", () => {
    const r = nowNext(day, at("09:42"));
    expect(r.state).toBe("lesson");
    expect(r.current?.id).toBe("p1");
    expect(r.next?.id).toBe("p2");
    expect(r.minutesLeft).toBe(18);
    expect(r.progress).toBeCloseTo(27 / 45);
  });

  it("during a break: the next lesson, not the break", () => {
    const r = nowNext(day, at("10:50"));
    expect(r.state).toBe("break");
    expect(r.current?.id).toBe("break");
    expect(r.next?.id).toBe("p3");
    expect(r.minutesToNext).toBe(10);
  });

  it("before the first bell and after the last", () => {
    expect(nowNext(day, at("08:10")).state).toBe("before");
    expect(nowNext(day, at("08:10")).next?.id).toBe("p1");
    expect(nowNext(day, at("08:10")).dayStart).toBe("09:00");
    const after = nowNext(day, at("15:30"));
    expect(after.state).toBe("after");
    expect(after.next).toBeNull();
  });

  it("a holiday has no periods to show", () => {
    expect(nowNext({ closed: true, periods: [] }, at("10:00")).state).toBe("closed");
    expect(nowNext(null, at("10:00")).state).toBe("none");
  });

  it("greets by the time of day", () => {
    expect(greetingKey(at("08:00"))).toBe("student.goodMorning");
    expect(greetingKey(at("13:00"))).toBe("student.goodAfternoon");
    expect(greetingKey(at("18:00"))).toBe("student.goodEvening");
  });
});
