import path from "node:path";

import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    port: 5173,
    host: "127.0.0.1",
    // Transform the app when the server starts, so a page's first visit doesn't wait for it.
    warmup: { clientFiles: ["./src/main.tsx", "./src/App.tsx", "./src/{components,routes,hooks,services,lib}/**/!(*.test).{ts,tsx}"] },
  },
  build: {
    rollupOptions: {
      output: {
        // Long-lived vendor chunks for what every screen needs. Everything else
        // (recharts included) is left to Rollup, so it lands in the lazily loaded
        // page chunks that use it instead of the first download.
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          if (/node_modules[\\/](react|react-dom|react-router|react-router-dom|@remix-run|scheduler)[\\/]/.test(id)) {
            return "react-vendor";
          }
          if (id.includes("@tanstack")) return "query";
          // Shell-level libraries: own chunks so app deploys don't bust their cache.
          if (id.includes("framer-motion") || id.includes("motion-dom") || id.includes("motion-utils")) return "motion";
          if (id.includes("@dicebear")) return "avatars";
          return undefined;
        },
      },
    },
  },
});
