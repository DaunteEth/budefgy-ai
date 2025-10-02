import type { NextConfig } from "next"
import path from "path"

const nextConfig: NextConfig = {
  eslint: {
    ignoreDuringBuilds: true,
  },
  experimental: {
    // Ensure Turbopack also resolves the Devtools SegmentViewNode to our stub in dev
    turbo: {
      resolveAlias: {
        "next/dist/next-devtools/userspace/app/segment-explorer-node": path.resolve(__dirname, "lib/devtools/SegmentViewNode.tsx"),
        "next/dist/esm/next-devtools/userspace/app/segment-explorer-node": path.resolve(__dirname, "lib/devtools/SegmentViewNode.tsx"),
      },
    },
  },
  webpack: (config, { dev }) => {
    // In dev, alias Next Devtools' SegmentViewNode to a no-op stub to avoid crashes
    if (dev) {
      config.resolve = config.resolve || {}
      config.resolve.alias = {
        ...(config.resolve.alias || {}),
        // Both CJS and ESM paths used by Next
        "next/dist/next-devtools/userspace/app/segment-explorer-node": path.resolve(__dirname, "lib/devtools/SegmentViewNode.tsx"),
        "next/dist/esm/next-devtools/userspace/app/segment-explorer-node": path.resolve(__dirname, "lib/devtools/SegmentViewNode.tsx"),
      }
    }
    return config
  },
}

export default nextConfig
