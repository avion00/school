import type { AxiosAdapter, InternalAxiosRequestConfig } from "axios";
import { AxiosError } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getActiveSchool, setActiveSchool } from "@/lib/activeSchool";
import { api } from "@/lib/api";

const store = new Map<string, string>();
const sent: InternalAxiosRequestConfig[] = [];

function respond(config: InternalAxiosRequestConfig, status: number, data: unknown) {
  const response = { data, status, statusText: "", headers: {}, config };
  if (status >= 400) {
    return Promise.reject(new AxiosError("failed", String(status), config, null, response));
  }
  return Promise.resolve(response);
}

beforeEach(() => {
  store.clear();
  sent.length = 0;
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  api.defaults.adapter = undefined;
});

describe("school scope header", () => {
  it("sends X-School-ID for the selected school, and nothing without one", async () => {
    api.defaults.adapter = ((config) => { sent.push(config); return respond(config, 200, {}); }) as AxiosAdapter;
    await api.get("/students/");
    setActiveSchool("school-b");
    await api.get("/students/");
    expect(sent[0].headers.get("X-School-ID")).toBeUndefined();
    expect(sent[1].headers.get("X-School-ID")).toBe("school-b");
  });

  it("forgets a school the user can no longer access and retries unscoped", async () => {
    setActiveSchool("gone");
    api.defaults.adapter = ((config) => {
      sent.push(config);
      return config.headers.get("X-School-ID")
        ? respond(config, 403, { detail: "You don't have access to that school.", code: "school_not_allowed" })
        : respond(config, 200, { ok: true });
    }) as AxiosAdapter;
    const res = await api.get("/students/");
    expect(res.data).toEqual({ ok: true });
    expect(sent).toHaveLength(2);
    expect(getActiveSchool()).toBeNull();
  });

  it("does not swallow other 403s", async () => {
    setActiveSchool("school-a");
    api.defaults.adapter = ((config) => respond(config, 403, { detail: "Forbidden" })) as AxiosAdapter;
    await expect(api.get("/students/")).rejects.toBeInstanceOf(AxiosError);
    expect(getActiveSchool()).toBe("school-a");
  });
});
