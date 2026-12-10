import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Dynamic Supabase dashboards — keep classic request-time rendering for MVP.
  cacheComponents: false,
  // Hide the dev-tools badge. It sits over the page and covers the layout.
  devIndicators: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
