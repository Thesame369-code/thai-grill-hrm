import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  poweredByHeader: false,
  experimental: {
    serverActions: { bodySizeLimit: "6mb" }, // ảnh selfie / minh chứng đã nén ~100–300KB
    optimizePackageImports: ["@supabase/supabase-js"],
  },
};

export default nextConfig;
