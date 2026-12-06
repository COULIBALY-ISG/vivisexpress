// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { loadEnv } from "vite";

// Vite exposes VITE_* values to browser code, but server functions in this
// project read secrets from process.env. Load the local server-only values for
// the dev server without overriding variables supplied by the host.
const localServerEnvMode = process.argv.some(
  (argument) => argument === "build" || argument === "preview",
)
  ? "production"
  : "development";
const localServerEnv = loadEnv(localServerEnvMode, process.cwd(), "");
const serverOnlyEnvironmentNames = new Set([
  "ADMIN_CODE",
  "FIREBASE_MESSAGING_API_KEY",
  "LOVABLE_API_KEY",
  "LOVABLE_CRON_SECRET",
  "LOVABLE_CRON_SECRET_PREVIOUS",
  "SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_SECRET_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "SUPABASE_URL",
]);
for (const [name, value] of Object.entries(localServerEnv)) {
  if (serverOnlyEnvironmentNames.has(name) && process.env[name] === undefined) {
    process.env[name] = value;
  }
}

export default defineConfig({
  // Build Nitro output for the Vercel Functions runtime used by this deployment.
  nitro: { preset: "vercel" },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
