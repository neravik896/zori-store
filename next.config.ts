import type { NextConfig } from "next";
const config: NextConfig = {
  devIndicators: false,
  outputFileTracingRoot: process.cwd(),
  experimental: { optimizePackageImports: ["lucide-react"] },
  serverExternalPackages: ["@electric-sql/pglite", "postgres", "sharp"],
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Content-Security-Policy",
            value:
              "base-uri 'self'; object-src 'none'; frame-ancestors https://web.telegram.org; form-action 'self' https://www.liqpay.ua",
          },
        ],
      },
      {
        source: "/admin/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Content-Security-Policy",
            value:
              "base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'",
          },
        ],
      },
      {
        source: "/media/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public,max-age=86400,stale-while-revalidate=604800",
          },
        ],
      },
    ];
  },
};
export default config;
