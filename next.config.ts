import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Receipt photos are posted to a server action (the server caps them at 4 MB; Vercel at 4.5 MB).
    serverActions: { bodySizeLimit: "4.5mb" },
  },
  // Twang's word lists are read from disk at run time, so ship them with its pages.
  outputFileTracingIncludes: {
    "/twang/**": ["./data/twang/*.gz"],
  },
};

export default nextConfig;
