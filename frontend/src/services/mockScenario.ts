/**
 * Dev-only switch for how mock services behave, so loading, empty and error
 * states can be checked without a backend. Set from the dev theme panel;
 * ignored in production builds.
 */
export type MockScenario = "normal" | "slow" | "empty" | "error";

export const MOCK_SCENARIOS: MockScenario[] = ["normal", "slow", "empty", "error"];

const STORAGE_KEY = "schoolos-mock-scenario";
const listeners = new Set<() => void>();

function read(): MockScenario {
  if (!import.meta.env.DEV) return "normal";
  try {
    const v = localStorage.getItem(STORAGE_KEY) as MockScenario | null;
    return v && MOCK_SCENARIOS.includes(v) ? v : "normal";
  } catch {
    return "normal";
  }
}

let current: MockScenario = read();

export function getMockScenario(): MockScenario {
  return current;
}

export function setMockScenario(next: MockScenario) {
  current = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    /* storage blocked: keep it for this session only */
  }
  listeners.forEach((l) => l());
}

export function subscribeMockScenario(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
