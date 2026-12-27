import type { NextConfig } from "next";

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
  experimental: { agentUpgrade: false },
};

export default nextConfig;
