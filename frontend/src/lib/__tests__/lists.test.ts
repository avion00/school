/**
 * Shared list / loading helpers: DRF ordering, page fetching, lazy page chunks,
 * stale-chunk detection, and the label <-> API value maps list filters rely on.
 */
import type { AxiosAdapter, InternalAxiosRequestConfig } from "axios";
import { afterEach, describe, expect, it, vi } from "vitest";

import { INVOICE_ORDERING, INVOICE_STATUS_VALUE, METHOD_LABEL, METHOD_VALUE, STUDENT_FEE_ORDERING } from "@/api/billing";
import { fetchPage, ordering } from "@/api/paged";
import { STUDENT_ORDERING } from "@/api/students";
import { isChunkLoadError } from "@/components/ErrorBoundary";
import { api } from "@/lib/api";
import { lazyModule, lazyNamed } from "@/lib/lazyRoute";

afterEach(() => {
  api.defaults.adapter = undefined;
});

describe("ordering", () => {
  it("maps a table column to DRF ordering, multi-field and descending", () => {
    expect(ordering(STUDENT_ORDERING, "name", "asc")).toBe("first_name,last_name");
    expect(ordering(STUDENT_ORDERING, "name", "desc")).toBe("-first_name,-last_name");
    expect(ordering(INVOICE_ORDERING, "balance", "desc")).toBe("-balance_due");
    expect(ordering(STUDENT_FEE_ORDERING, "nextDueDate", "asc")).toBe("next_due_date");
  });

  it("drops unknown columns instead of sending a field the API would reject", () => {
    expect(ordering(STUDENT_ORDERING, "photo", "asc")).toBeUndefined();
  });
});

describe("fetchPage", () => {
  it("requests one page with the filters and maps the rows", async () => {
    const seen: InternalAxiosRequestConfig[] = [];
    api.defaults.adapter = ((config) => {
      seen.push(config);
      return Promise.resolve({
        data: { count: 42, next: "…", previous: null, results: [{ id: "a", n: 1 }, { id: "b", n: 2 }] },
        status: 200, statusText: "", headers: {}, config,
      });
    }) as AxiosAdapter;

    const page = await fetchPage<{ id: string; n: number }, string>(
      "/students/", { page: 3, page_size: 10, status: "active" }, (r) => `${r.id}${r.n}`);

    expect(page).toEqual({ rows: ["a1", "b2"], count: 42 });
    expect(seen[0].url).toBe("/students/");
    expect(seen[0].params).toEqual({ page: 3, page_size: 10, status: "active" });
  });
});

describe("label <-> API value maps", () => {
  it("round-trip, so a filter picked by label reaches the API as its value", () => {
    for (const [value, label] of Object.entries(METHOD_LABEL)) expect(METHOD_VALUE[label]).toBe(value);
    expect(INVOICE_STATUS_VALUE.Overdue).toBe("overdue");
    expect(INVOICE_STATUS_VALUE["Partially Paid"]).toBe("partial");
  });
});

describe("lazy page chunks", () => {
  it("loads a module once however many of its pages render", async () => {
    const load = vi.fn(async () => ({ A: () => null, B: () => null }));
    const mod = lazyModule(load);
    // React.lazy components start loading when first rendered; force it here.
    const init = (c: unknown) => (c as { _init: (p: unknown) => unknown; _payload: unknown });
    for (const c of [mod.A, mod.B, mod.A]) {
      try { init(c)._init(init(c)._payload); } catch (pending) { await pending; }
    }
    expect(load).toHaveBeenCalledTimes(1);
    expect(mod.A).toBe(mod.A); // the same lazy component every time (stable identity)
  });

  it("resolves a named export", async () => {
    const Page = () => null;
    const lazyPage = lazyNamed(async () => ({ Page }), "Page") as unknown as { _init: (p: unknown) => unknown; _payload: unknown };
    let result: unknown;
    try { result = lazyPage._init(lazyPage._payload); } catch (pending) {
      await pending;
      result = lazyPage._init(lazyPage._payload);
    }
    expect(result).toBe(Page);
  });
});

describe("isChunkLoadError", () => {
  it("recognises a stale chunk after a deploy (Chrome, Safari, Firefox wording)", () => {
    expect(isChunkLoadError(new TypeError("Failed to fetch dynamically imported module: /assets/StudentsPage-x.js"))).toBe(true);
    expect(isChunkLoadError(new TypeError("Importing a module script failed."))).toBe(true);
    expect(isChunkLoadError(new TypeError("error loading dynamically imported module"))).toBe(true);
  });

  it("treats ordinary crashes as page errors", () => {
    expect(isChunkLoadError(new TypeError("Cannot read properties of undefined (reading 'name')"))).toBe(false);
  });
});
