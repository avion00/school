/**
 * The ONE way school data is kept: a partition per school.
 *
 *  - `createTenantStore`: one lazily built object per school.
 *  - `tenantState`: for a module with several loose variables; their values are
 *    swapped when the school changes.
 */
import type { SchoolId } from "@/types/tenancy";

import { currentSchoolId, registerSwapper } from "./context";

export interface TenantStore<T> {
  /** The current school's state, built the first time it is asked for. */
  get: () => T;
  set: (value: T) => void;
  has: (schoolId?: SchoolId) => boolean;
  /** The state of a school if it exists; never builds. */
  peek: (schoolId?: SchoolId) => T | undefined;
  /** Forget the current school's state. */
  reset: () => void;
  /** Forget every school's state (tests). */
  resetAll: () => void;
}

export function createTenantStore<T>(_name: string, build: (schoolId: SchoolId) => T): TenantStore<T> {
  const parts = new Map<SchoolId, T>();
  return {
    get() {
      const id = currentSchoolId();
      let value = parts.get(id);
      if (value === undefined) {
        value = build(id);
        parts.set(id, value);
      }
      return value;
    },
    set: (value) => void parts.set(currentSchoolId(), value),
    has: (id = currentSchoolId()) => parts.has(id),
    peek: (id = currentSchoolId()) => parts.get(id),
    reset: () => void parts.delete(currentSchoolId()),
    resetAll: () => parts.clear(),
  };
}

/** A Map whose contents are the current school's. */
export function tenantMap<K, V>(name: string, init: (schoolId: SchoolId) => Iterable<readonly [K, V]> = () => []): Map<K, V> {
  const store = createTenantStore(name, (id) => new Map<K, V>(init(id)));
  const view: Map<K, V> = {
    get: (key) => store.get().get(key),
    set(key, value) { store.get().set(key, value); return view; },
    has: (key) => store.get().has(key),
    delete: (key) => store.get().delete(key),
    clear: () => store.get().clear(),
    forEach: (fn, self) => store.get().forEach(fn, self),
    entries: () => store.get().entries(),
    keys: () => store.get().keys(),
    values: () => store.get().values(),
    get size() { return store.get().size; },
    [Symbol.iterator]: () => store.get()[Symbol.iterator](),
    [Symbol.toStringTag]: "TenantMap",
  };
  return view;
}

/** A Set whose contents are the current school's. */
export function tenantSet<T>(name: string): Pick<Set<T>, "add" | "has" | "delete" | "clear" | "size"> & Iterable<T> {
  const store = createTenantStore(name, () => new Set<T>());
  return {
    add: (value) => store.get().add(value),
    has: (value) => store.get().has(value),
    delete: (value) => store.get().delete(value),
    clear: () => store.get().clear(),
    get size() { return store.get().size; },
    [Symbol.iterator]: () => store.get()[Symbol.iterator](),
  };
}

export interface TenantStateHooks<S> {
  /** Starting values for a school seen for the first time. */
  init: (schoolId: SchoolId) => S;
  /** Reads the module's variables. */
  save: () => S;
  /** Writes them. */
  load: (state: S) => void;
}

/**
 * Registers a module's variables as school data. The variables must already hold
 * the current school's starting values when this is called.
 */
export function tenantState<S>(name: string, hooks: TenantStateHooks<S>) {
  const parts = new Map<SchoolId, S>();
  registerSwapper({
    name,
    save: (from) => void parts.set(from, hooks.save()),
    load: (to) => hooks.load(parts.get(to) ?? hooks.init(to)),
  });
  return {
    /** Forget the other schools (tests). The current school is reset by the module itself. */
    forgetOthers: () => parts.clear(),
  };
}
