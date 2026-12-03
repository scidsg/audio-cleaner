import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
export default defineConfig({
  base: process.env.BASE_PATH || "/audio-cleaner/",
  plugins: [react()],
  define: {
    __BUILD_COMMIT__: JSON.stringify(
      process.env.GITHUB_SHA || "local-development",
    ),
  },
  worker: { format: "es" },
  test: { include: ["tests/**/*.test.ts"] },
});
