// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { loadEnv, type Plugin } from "vite";
import { readFileSync } from "node:fs";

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
  "ACCESS_CODE_PEPPER",
  "ADMIN_AUTH_USER_ID",
  "FIREBASE_SERVICE_ACCOUNT_JSON",
  "PUSH_CRON_SECRET",
  "PUSH_CRON_SECRET_PREVIOUS",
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

const packageMetadata = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version?: string };
const appVersion = /^\d+\.\d+\.\d+$/.test(packageMetadata.version ?? "")
  ? packageMetadata.version!
  : "1.0.0";
const appBuildDate = new Date().toISOString();
const commitSha = process.env["VERCEL_GIT_COMMIT_SHA"] ?? process.env["GITHUB_SHA"] ?? process.env["COMMIT_SHA"];
const appBuildId = commitSha?.slice(0, 7) || appBuildDate.replace(/[-:.TZ]/g, "").slice(0, 14);
const versionManifest = JSON.stringify({
  name: "VIVIS",
  version: `v${appVersion}`,
  buildId: appBuildId,
  buildDate: appBuildDate,
});

const appVersionManifestPlugin: Plugin = {
  name: "vivis-app-version-manifest",
  apply: "build",
  generateBundle() {
    this.emitFile({ type: "asset", fileName: "version.json", source: versionManifest });
  },
};

export default defineConfig({
  plugins: [appVersionManifestPlugin],
  vite: {
    define: {
      __APP_VERSION__: JSON.stringify(appVersion),
      __APP_BUILD_ID__: JSON.stringify(appBuildId),
      __APP_BUILD_DATE__: JSON.stringify(appBuildDate),
    },
  },
  // Build Nitro output for the Vercel Functions runtime used by this deployment.
  nitro: { preset: "vercel" },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
