/**
 * Runs the timetable generator off the main thread. Posts progress while it
 * works and the result at the end. Cancelling = the page terminates the
 * worker (the generator is synchronous, so it can't read a cancel message).
 */
import type { GenerationConfig, GenerationProgress, GenerationResult, Lesson } from "@/types/timetable";

import type { SchedulerContext } from "./context";
import { generateTimetable } from "./generate";

export interface GenerateRequest {
  config: GenerationConfig;
  ctx: SchedulerContext;
  base: Lesson[];
}

export type GenerateMessage =
  | { type: "progress"; progress: GenerationProgress }
  | { type: "done"; result: GenerationResult }
  | { type: "error"; message: string };

/** The worker's own postMessage (the app's types are the DOM ones). */
const post = (m: GenerateMessage) => (self as unknown as { postMessage(message: GenerateMessage): void }).postMessage(m);

self.onmessage = (e: MessageEvent<GenerateRequest>) => {
  const { config, ctx, base } = e.data;
  try {
    const result = generateTimetable(config, ctx, base, {
      onProgress: (progress) => post({ type: "progress", progress }),
      now: () => performance.now(),
    });
    post({ type: "done", result });
  } catch (err) {
    post({ type: "error", message: err instanceof Error ? err.message : "Generation failed." });
  }
};
