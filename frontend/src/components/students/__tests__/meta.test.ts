import { describe, expect, it } from "vitest";

import { rollCode, suggestAction } from "../meta";

describe("student meta helpers", () => {
  it("suggests retaining failed students and promoting everyone else", () => {
    expect(suggestAction({ result: "fail" })).toBe("retain");
    expect(suggestAction({ result: "pass" })).toBe("promote");
    expect(suggestAction({ result: null })).toBe("promote");
  });

  it("builds roll codes as class (2 digits) + section + roll (3 digits)", () => {
    expect(rollCode("Class 8", "A", 12)).toBe("08A012");
    expect(rollCode("Class 10", "B", 3)).toBe("10B003");
    expect(rollCode("Class 8", null, 4)).toBe("08004");
    expect(rollCode("Class 8", "A", null)).toBe("—");
  });
});
