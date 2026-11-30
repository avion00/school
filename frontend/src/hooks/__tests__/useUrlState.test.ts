import { describe, expect, it } from "vitest";

import { readUrlState, writeUrlState } from "../useUrlState";

const DEFAULTS = { q: "", tab: "all", page: "1" };

describe("URL state", () => {
  it("reads known keys and falls back to defaults", () => {
    const state = readUrlState(new URLSearchParams("q=Aarav&page=3&other=x"), DEFAULTS);
    expect(state).toEqual({ q: "Aarav", tab: "all", page: "3" });
  });

  it("writes a patch, dropping empty and default values to keep URLs short", () => {
    const next = writeUrlState(new URLSearchParams("q=Aarav&page=3&other=x"), DEFAULTS, { q: "", tab: "active", page: "1" });
    expect(next.toString()).toBe("other=x&tab=active");
  });

  it("round-trips", () => {
    const written = writeUrlState(new URLSearchParams(), DEFAULTS, { q: "Diya Thapa", page: "2" });
    expect(readUrlState(written, DEFAULTS)).toEqual({ q: "Diya Thapa", tab: "all", page: "2" });
  });
});
