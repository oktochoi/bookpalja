import type { NextConfig } from "next";
import { envProblem } from "./lib/deploy";

// Without these the site would be built and then answer nothing.
const problem = process.env.VERCEL ? envProblem() : null;
if (problem) throw new Error(`${problem} See docs/DEPLOY.md.`);

/** For every answer. Addresses can hold an invitation, so other sites are never told them. */
const SECURITY = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" }, // the wireframes frame themselves
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'" },
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  // PDFKit reads its own data files at runtime.
  serverExternalPackages: ["pdfkit"],
  // AGENTS.md is maintained by hand; keep `next dev` from rewriting it.
  agentRules: false,
  // The badge covers bottom toolbars at phone sizes; errors still show.
  devIndicators: false,
  // Addresses of the starter's demo pages.
  redirects: async () => [
    { source: "/auth/login", destination: "/login", permanent: false },
    { source: "/auth/sign-up", destination: "/signup", permanent: false },
    { source: "/auth/sign-up-success", destination: "/login", permanent: false },
    { source: "/protected", destination: "/library", permanent: false },
  ],
  headers: async () => [{ source: "/:path*", headers: SECURITY }],
  poweredByHeader: false,
  // Decided once, while building: a page prerendered with it must also be finished with it.
  env: { MEASURE: process.env.VERCEL_ENV === "production" ? "on" : "" },
  experimental: { agentUpgrade: false },
};

export default nextConfig;
