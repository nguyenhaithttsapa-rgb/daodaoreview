import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingExcludes: {
    '*': ['./public/thumbnails/**/*'],
  },
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: '/thumbnails/:id',
          destination: '/api/thumbnail/:id',
        },
      ],
      afterFiles: [
        {
          source: '/series/:slug',
          destination: '/watch/:slug',
        },
      ],
    };
  },
};

export default nextConfig;
