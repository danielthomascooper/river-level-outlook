import type { NextConfig } from "next";

// Data files are not content-hashed, so max-age plus stale-while-revalidate is the oldest copy a visitor can see.
const cache = (maxAge: number, swr: number) => [{ key: "Cache-Control", value: `public, max-age=${maxAge}, stale-while-revalidate=${swr}` }];

const nextConfig: NextConfig = {
  headers: async () => [
    { source: "/data/v1/latest.json", headers: cache(60, 300) },
    { source: "/data/v1/hourly/:file*", headers: cache(300, 600) },
    { source: "/data/v1/:file((?!latest\\.json$|hourly/).+)", headers: cache(300, 300) },
    { source: "/geo/:file*", headers: cache(600, 3000) },
    { source: "/official/:file*", headers: cache(600, 3000) },
    { source: "/basemap/:file*", headers: [...cache(86400, 604800), { key: "Content-Type", value: "application/x-protobuf" }] },
  ],
  // Hourly forecasts live in their own static deployment, so a new issue needs no site rebuild.
  rewrites: async () => [
    { source: "/data/v1/hourly/:path*", destination: "https://flood-hourly.vercel.app/v1/hourly/:path*" },
  ],
  redirects: async () => [
    { source: "/outlook", destination: "/", permanent: true },
    { source: "/status", destination: "/about#latest", permanent: true },
    { source: "/skill", destination: "/accuracy", permanent: true },
    { source: "/all", destination: "/rivers", permanent: true },
  ],
};

export default nextConfig;
