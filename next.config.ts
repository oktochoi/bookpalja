import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // PDFKit reads its own data files at runtime.
  serverExternalPackages: ["pdfkit"],
  // AGENTS.md is maintained by hand; keep `next dev` from rewriting it.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
