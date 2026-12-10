import { describe, expect, it } from "vitest";
import { formatNpPhone, isMobile, normalizeNpPhone, phoneProblem } from "../phone";

describe("Nepal phone numbers", () => {
  it("normalises every common way of writing a mobile", () => {
    for (const raw of ["9841234567", "+977 9841234567", "+977-984-1234567", "00977 9841234567", "977 9841234567", "९८४१२३४५६७"]) {
      expect(normalizeNpPhone(raw)).toBe("+9779841234567");
    }
  });
  it("accepts 97 and 98 mobiles only", () => {
    expect(isMobile("9741234567")).toBe(true);
    expect(isMobile("9612345678")).toBe(false);
    expect(isMobile("984123456")).toBe(false);
  });
  it("keeps landlines without the trunk 0", () => {
    expect(normalizeNpPhone("01-4412345")).toBe("+97714412345");
    expect(isMobile("01-4412345")).toBe(false);
  });
  it("explains what's wrong", () => {
    expect(phoneProblem("")).toMatch(/Enter/);
    expect(phoneProblem("9612345678")).toMatch(/97 or 98/);
    expect(phoneProblem("98412345")).toMatch(/10 digits/);
    expect(phoneProblem("9841234567")).toBeNull();
  });
  it("formats for display", () => {
    expect(formatNpPhone("+9779841234567")).toBe("984-1234567");
  });
});
