import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// OGCRM_API_PROXY points the dev server at another backend, e.g. http://127.0.0.1:8001.
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // The backend runs on :8000. Same-origin in development keeps the refresh cookie simple.
    proxy: { "/api": { target: env.OGCRM_API_PROXY ?? "http://127.0.0.1:8000" } },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    css: false,
  },
});
