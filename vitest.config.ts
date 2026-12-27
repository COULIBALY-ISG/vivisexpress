import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify("1.0.0-test"),
    __APP_BUILD_ID__: JSON.stringify("test-build"),
    __APP_BUILD_DATE__: JSON.stringify("2026-12-25T00:00:00.000Z"),
  },
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
