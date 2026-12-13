/**
 * A homework answer in progress, kept on this device per school, student and
 * homework: the text as it is typed, the photos and files picked, and whether
 * it is waiting to be sent (queued while offline).
 */
import type { HomeworkFile } from "@/types/homework";

const PREFIX = "schoolos-homework-draft";

export interface HomeworkDraft {
  text: string;
  files: HomeworkFile[];
  /** The note for the teacher (older drafts have none). */
  note?: string;
  /** Sent while offline: waiting in the queue under this client id. */
  queuedId: string | null;
  savedAt: number;
}

const keyOf = (scope: string, homeworkId: string) => `${PREFIX}:${scope}:${homeworkId}`;

export function readDraft(scope: string, homeworkId: string): HomeworkDraft | null {
  try {
    const raw = window.localStorage.getItem(keyOf(scope, homeworkId));
    return raw ? (JSON.parse(raw) as HomeworkDraft) : null;
  } catch {
    return null;
  }
}

/** Saves the draft; returns false when the device has no room (big photos), so the page can say so. */
export function writeDraft(scope: string, homeworkId: string, draft: Omit<HomeworkDraft, "savedAt">): boolean {
  try {
    window.localStorage.setItem(keyOf(scope, homeworkId), JSON.stringify({ ...draft, savedAt: Date.now() } satisfies HomeworkDraft));
    return true;
  } catch {
    try {
      // Keep at least the words.
      window.localStorage.setItem(keyOf(scope, homeworkId), JSON.stringify({ ...draft, files: [], savedAt: Date.now() } satisfies HomeworkDraft));
    } catch {
      /* nothing kept */
    }
    return false;
  }
}

export function clearDraft(scope: string, homeworkId: string) {
  try {
    window.localStorage.removeItem(keyOf(scope, homeworkId));
  } catch {
    /* ignore */
  }
}
