import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  turbopack: { root: path.resolve(__dirname, "..") },
  async redirects() {
    return [{ source: "/tour/detail/:slug", destination: "/tour/:slug", permanent: false }];
  }
};

export default nextConfig;
