/**
 * Turns the in-memory stores into JSON and back. Maps, Sets and Dates keep
 * their types, and an object referenced from two places (an invoice in a list
 * and in an index) is one object again after reading.
 */
type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

const isObject = (v: unknown): v is object => typeof v === "object" && v !== null;

const childrenOf = (value: object): unknown[] => {
  if (value instanceof Map) return [...value].flat();
  if (value instanceof Set) return [...value];
  if (value instanceof Date) return [];
  // Getters (derived views) are not stored.
  return Object.values(Object.getOwnPropertyDescriptors(value)).flatMap((d) => (d.enumerable && "value" in d ? [d.value] : []));
};

export function encode(root: unknown): Json {
  // First pass: which objects appear more than once.
  const seen = new Set<object>();
  const shared = new Set<object>();
  const stack: unknown[] = [root];
  while (stack.length) {
    const v = stack.pop();
    if (!isObject(v)) continue;
    if (seen.has(v)) {
      shared.add(v);
      continue;
    }
    seen.add(v);
    for (const child of childrenOf(v)) stack.push(child);
  }

  const ids = new Map<object, number>();
  const write = (v: unknown): Json => {
    if (v === undefined || typeof v === "function") return null;
    if (!isObject(v)) return v as Json;
    const known = ids.get(v);
    if (known !== undefined) return { "~r": known };
    const id = shared.has(v) ? ids.size + 1 : undefined;
    if (id !== undefined) ids.set(v, id);
    const tag: Record<string, number> = id === undefined ? {} : { "~i": id };
    if (v instanceof Date) return { ...tag, "~t": "date", v: v.toISOString() };
    if (v instanceof Map) return { ...tag, "~t": "map", v: [...v].map(([k, x]) => [write(k), write(x)]) };
    if (v instanceof Set) return { ...tag, "~t": "set", v: [...v].map(write) };
    if (Array.isArray(v)) {
      const items = v.map(write);
      return id === undefined ? items : { ...tag, "~t": "list", v: items };
    }
    const out: { [key: string]: Json } = { ...tag };
    for (const [key, d] of Object.entries(Object.getOwnPropertyDescriptors(v))) {
      if (d.enumerable && "value" in d && d.value !== undefined && typeof d.value !== "function") out[key] = write(d.value);
    }
    return out;
  };
  return write(root);
}

export function decode<T = unknown>(data: unknown): T {
  const byId = new Map<number, unknown>();
  const read = (v: unknown): unknown => {
    if (!isObject(v)) return v;
    if (Array.isArray(v)) return v.map(read);
    const node = v as Record<string, unknown>;
    if (typeof node["~r"] === "number") return byId.get(node["~r"]);
    const remember = <R>(made: R): R => {
      if (typeof node["~i"] === "number") byId.set(node["~i"], made);
      return made;
    };
    switch (node["~t"]) {
      case "date":
        return remember(new Date(node.v as string));
      case "map": {
        const map = remember(new Map<unknown, unknown>());
        for (const [k, x] of node.v as [unknown, unknown][]) map.set(read(k), read(x));
        return map;
      }
      case "set": {
        const set = remember(new Set<unknown>());
        for (const x of node.v as unknown[]) set.add(read(x));
        return set;
      }
      case "list": {
        const list = remember([] as unknown[]);
        for (const x of node.v as unknown[]) list.push(read(x));
        return list;
      }
      default: {
        const out = remember({} as Record<string, unknown>);
        for (const [key, x] of Object.entries(node)) if (key !== "~i") out[key] = read(x);
        return out;
      }
    }
  };
  return read(data) as T;
}
