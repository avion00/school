import { describe, expect, it } from "vitest";
import { childNumber, deriveFamilies, familyDues, familyName, pickPrimaryPayer } from "../families";
import { guardian, link } from "./fixtures";

describe("families", () => {
  it("joins students who share any guardian, transitively", () => {
    const fams = deriveFamilies([
      link("g1", "s1", "father"),
      link("g2", "s1", "mother"),
      link("g2", "s2", "mother"), // s2 is s1's half-sibling through g2
      link("g3", "s2", "father"),
      link("g4", "s3", "mother"),
    ]);
    expect(fams).toHaveLength(2);
    const big = fams.find((f) => f.studentIds.includes("s1"))!;
    expect(big.studentIds).toEqual(["s1", "s2"]);
    expect(big.guardianIds).toEqual(["g1", "g2", "g3"]);
  });
  it("picks the fee payer, then the primary contact, then father", () => {
    const links = [link("g1", "s1", "father"), link("g2", "s1", "mother", { isPrimaryContact: true })];
    expect(pickPrimaryPayer(["g1", "g2"], links)).toBe("g2");
    expect(pickPrimaryPayer(["g1", "g2"], [link("g1", "s1", "father"), link("g2", "s1", "mother", { isFeePayer: true }), link("g1", "s2", "father", { isPrimaryContact: true })])).toBe("g2");
    expect(pickPrimaryPayer(["g1", "g2"], [link("g2", "s1", "mother"), link("g1", "s1", "father")])).toBe("g1");
  });
  it("names the family by its shared surname", () => {
    expect(familyName([guardian("a", { lastName: "Thapa" }), guardian("b", { lastName: "Thapa" }), guardian("c", { lastName: "Gurung" })])).toBe("Thapa family");
  });
  it("adds up dues per family and numbers children", () => {
    const dues = new Map([["s1", { amount: 1000, overdue: false }], ["s2", { amount: 500, overdue: true }]]);
    expect(familyDues([{ familyId: "f", studentIds: ["s1", "s2", "s3"], payerGuardianId: null }], dues)).toEqual([{ familyId: "f", amount: 1500, overdue: true }]);
    expect(childNumber("s2", { studentIds: ["s1", "s2"] })).toBe(2);
    expect(childNumber("s9", null)).toBe(1);
  });
});
