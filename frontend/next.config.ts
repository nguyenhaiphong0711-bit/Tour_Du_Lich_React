import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  turbopack: { root: path.resolve(__dirname, "..") },
  async redirects() {
    return [{ source: "/tour/detail/:slug", destination: "/tour/:slug", permanent: false }];
  },
  async rewrites() {
    const apiUrl = process.env.API_INTERNAL_URL || "http://localhost:5000/api/v1";
    return [{ source: "/api/v1/:path*", destination: `${apiUrl}/:path*` }];
  }
};

export default nextConfig;
