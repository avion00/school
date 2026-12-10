import { describe, expect, it } from "vitest";
import { primaryContact, reachability, validateGuardianContact } from "../contacts";
import { guardian, link } from "./fixtures";

const map = (...gs: ReturnType<typeof guardian>[]) => new Map(gs.map((g) => [g.id, g]));

describe("contacts", () => {
  it("uses the primary-contact link first", () => {
    const gs = map(guardian("f", { relationDefault: "father" }), guardian("m"));
    expect(primaryContact("s1", [link("f", "s1", "father", { isPrimaryContact: true }), link("m", "s1", "mother")], gs)?.id).toBe("f");
  });
  it("falls back to mother then father, configurable", () => {
    const gs = map(guardian("f", { relationDefault: "father" }), guardian("m"));
    const links = [link("f", "s1", "father"), link("m", "s1", "mother")];
    expect(primaryContact("s1", links, gs)?.id).toBe("m");
    expect(primaryContact("s1", links, gs, ["father", "mother"])?.id).toBe("f");
  });
  it("prefers someone with a verified mobile and skips opted-out guardians", () => {
    const gs = map(guardian("m", { phones: [] }), guardian("gp", { relationDefault: "grandparent" }));
    expect(primaryContact("s1", [link("m", "s1", "mother"), link("gp", "s1", "grandparent")], gs)?.id).toBe("gp");
    const gs2 = map(guardian("m"), guardian("f", { relationDefault: "father" }));
    expect(primaryContact("s1", [link("m", "s1", "mother", { receivesCommunications: false }), link("f", "s1", "father")], gs2)?.id).toBe("f");
    expect(primaryContact("nobody", [], gs2)).toBeNull();
  });
  it("works out reachability", () => {
    expect(reachability(guardian("a")).reachable).toBe(true);
    const silent = guardian("b", { phones: [{ number: "+9779841000001", type: "mobile", isPrimary: true, verified: false, smsOptOut: false }] });
    expect(reachability(silent)).toEqual({ phone: false, app: false, email: false, reachable: false });
    expect(reachability({ ...silent, email: "a@b.np", emailVerified: true }).reachable).toBe(true);
  });
  it("validates contact details", () => {
    expect(validateGuardianContact(guardian("a"))).toEqual([]);
    expect(validateGuardianContact({ phones: [], email: "bad" })).toEqual(["Add at least one phone number.", "The email address isn't valid."]);
  });
});
