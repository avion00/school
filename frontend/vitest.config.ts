import path from "node:path";

import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  // The first account lookup builds every demo school, which takes a while on a busy machine.
  test: { environment: "node", include: ["src/**/*.test.ts"], testTimeout: 15_000 },
});
