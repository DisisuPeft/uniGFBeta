import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    deviceSizes: [
      640, 750, 828, 1080, 1200, 1920, 2560, 3840,
    ],
    qualities: [100, 75],
    formats: ["image/webp"],
  },

  async rewrites() {
    return [
      {
        source: "/api/media/:path*",
        destination: "http://localhost:8000/media/:path*",
      },
    ];
  },
};

export default nextConfig;