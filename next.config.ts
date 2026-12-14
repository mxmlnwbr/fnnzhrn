import type { NextConfig } from "next";
import { syncConfigured } from "./src/lib/env";

const nextConfig: NextConfig = {
  // Tells the browser whether to offer sign-in; only this flag is exposed, never the settings themselves.
  env: { NEXT_PUBLIC_SYNC_ENABLED: syncConfigured() ? "1" : "" },
  // Tesseract (OCR of uploaded notices) starts its own worker thread from files in its package, so it stays outside the bundle.
  serverExternalPackages: ["tesseract.js"],
  outputFileTracingIncludes: {
    // The Cockpit route reads its HTML file at runtime.
    "/cockpit": ["./src/app/cockpit/cockpit.html"],
    // Tesseract picks its WebAssembly build at runtime, which file tracing can't follow. Its worker thread and the
    // worker's own dependencies are traced through `workerPath` in src/lib/notice-text.ts.
    "/api/notice": ["./node_modules/.pnpm/tesseract.js-core@*/node_modules/tesseract.js-core/*.js"],
  },
  async redirects() {
    return [
      // The tracker used to live on its own subdomain. API paths keep their path, so sign-in links
      // that still point there (e.g. while BETTER_AUTH_URL was the old address) keep working.
      { source: "/api/:path*", has: [{ type: "host", value: "depot.fnnzhrn.ch" }], destination: "https://fnnzhrn.ch/api/:path*", permanent: false },
      { source: "/:path*", has: [{ type: "host", value: "depot.fnnzhrn.ch" }], destination: "https://fnnzhrn.ch/depot", permanent: true },
    ];
  },
};

export default nextConfig;
