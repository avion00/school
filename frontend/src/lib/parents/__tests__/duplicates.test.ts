import { describe, expect, it } from "vitest";
import { foldName, nameSimilarity, scoreDuplicates } from "../duplicates";
import { guardian, link } from "./fixtures";

describe("duplicates", () => {
  it("folds transliteration variants", () => {
    expect(foldName("Seeta Shrestha")).toBe(foldName("Sita Shresta"));
    expect(foldName("Lakshmi")).toBe(foldName("Laxmi"));
    expect(nameSimilarity("Bhattarai", "Bhatarai")).toBe(1);
    expect(nameSimilarity("Ram Thapa", "Sita Gurung")).toBeLessThan(0.5);
  });
  it("finds the same person entered twice, with reasons", () => {
    const gs = [
      guardian("a", { firstName: "Sita", lastName: "Shrestha" }),
      guardian("b", { firstName: "Seeta", lastName: "Shresta" }),
      guardian("c", { firstName: "Ram", lastName: "Gurung", relationDefault: "father", phones: [{ number: "+9779801111111", type: "mobile", isPrimary: true, verified: true, smsOptOut: false }] }),
    ];
    const out = scoreDuplicates(gs, [link("a", "s1", "mother"), link("b", "s1", "mother"), link("c", "s1", "father")]);
    expect(out).toHaveLength(1);
    expect(out[0].guardianIds).toEqual(["a", "b"]);
    expect(out[0].reasons).toEqual(expect.arrayContaining(["Same phone number", "Very similar name", "Same child", "Same address"]));
    expect(out[0].score).toBeGreaterThanOrEqual(90);
  });
  it("doesn't flag a child's two parents", () => {
    const gs = [
      guardian("m"),
      guardian("f", { firstName: "Ramesh", relationDefault: "father", phones: [{ number: "+9779841000002", type: "mobile", isPrimary: true, verified: true, smsOptOut: false }] }),
    ];
    expect(scoreDuplicates(gs, [link("m", "s1", "mother"), link("f", "s1", "father")])).toEqual([]);
  });
});
