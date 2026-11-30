/** Locking after wrong passwords (the school's rule) and how long is left. Pure. */
import { isLockedOut, type LockState } from "@/lib/access/security";

export { isLockedOut, registerFailure, UNLOCKED, type LockState } from "@/lib/access/security";

export const secondsLeft = (state: Pick<LockState, "lockedUntil">, now: string): number =>
  isLockedOut({ failedAttempts: 0, lockedUntil: state.lockedUntil }, now) ? Math.ceil((new Date(state.lockedUntil!).getTime() - new Date(now).getTime()) / 1000) : 0;

/** "14:05" for a countdown. */
export const clockText = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

export const attemptsLeft = (state: Pick<LockState, "failedAttempts">, allowed: number) => Math.max(0, allowed - state.failedAttempts);
