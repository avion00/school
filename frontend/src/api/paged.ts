/**
 * Server-side paginated lists.
 *
 * List screens ask the API for one page at a time, with search, filters and
 * sorting applied by the server (DRF `search`, filter fields, `ordering`), so they
 * stay fast however many students, invoices or tickets a school accumulates.
 *
 *   const list = usePagedList({ key: ["invoices"], path: "/fees/invoices/", map: mapInvoice,
 *                              params: { status, search, ordering }, page, pageSize: 25 });
 *   list.rows, list.count, list.isFetching ...
 */
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { get, type Page } from "./http";

export type ListParams = Record<string, string | number | boolean | undefined | null>;

export interface PagedResult<T> {
  rows: T[];
  count: number;
}

export function fetchPage<TApi, T>(path: string, params: ListParams, map: (row: TApi) => T): Promise<PagedResult<T>> {
  return get<Page<TApi>>(path, params).then((data) => ({ rows: data.results.map(map), count: data.count }));
}

export function usePagedList<TApi, T>(opts: {
  key: readonly unknown[];
  path: string;
  map: (row: TApi) => T;
  params?: ListParams;
  page: number;
  pageSize: number;
  enabled?: boolean;
}) {
  const params = { ...opts.params, page: opts.page, page_size: opts.pageSize };
  const query = useQuery({
    queryKey: [...opts.key, "page", params],
    queryFn: () => fetchPage(opts.path, params, opts.map),
    placeholderData: keepPreviousData, // keep the current page on screen while the next loads
    enabled: opts.enabled ?? true,
  });
  return {
    ...query,
    rows: query.data?.rows ?? [],
    count: query.data?.count ?? 0,
    totalPages: Math.max(1, Math.ceil((query.data?.count ?? 0) / opts.pageSize)),
  };
}

/** A value that settles `ms` after the last change (for search boxes). */
export function useDebounced<T>(value: T, ms = 300): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return settled;
}

/** DRF `ordering` from a sort field and direction, via a field-name map. */
export function ordering(map: Record<string, string>, field: string, dir: "asc" | "desc"): string | undefined {
  const api = map[field];
  if (!api) return undefined;
  return api.split(",").map((f) => (dir === "desc" ? `-${f}` : f)).join(",");
}

/**
 * List state (page, search, filters, sort) mirrored in the URL query string, so
 * reloading, the back button and shared links keep the same view.
 */
export function useListState<F extends Record<string, string>>(defaults: F & { page?: string }) {
  const [search, setSearch] = useSearchParams();
  const state = useMemo(() => {
    const out = { ...defaults } as F & { page?: string };
    for (const key of Object.keys(defaults)) {
      const v = search.get(key);
      if (v !== null) (out as Record<string, string>)[key] = v;
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);
  const page = Math.max(1, Number(search.get("page") ?? "1") || 1);

  function update(next: Partial<F>, opts: { keepPage?: boolean } = {}) {
    setSearch((prev) => {
      const p = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(next)) {
        if (v === undefined || v === "" || v === (defaults as Record<string, string>)[k]) p.delete(k);
        else p.set(k, String(v));
      }
      if (!opts.keepPage) p.delete("page");
      return p;
    }, { replace: true });
  }
  function setPage(n: number) {
    setSearch((prev) => {
      const p = new URLSearchParams(prev);
      if (n <= 1) p.delete("page");
      else p.set("page", String(n));
      return p;
    }, { replace: true });
  }
  function reset() {
    setSearch(new URLSearchParams(), { replace: true });
  }
  return { state, page, update, setPage, reset };
}
