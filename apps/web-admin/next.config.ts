import type { NextConfig } from "next";

const nextConfig = {
  reactStrictMode: false,
  compress: true, // Enable gzip compression
  transpilePackages: ['@tracking/shared-types'],
  // B255: tags each build, so reads the web admin kept in the browser (lib/operationalCache) never reach another build's pages
  env: { NEXT_PUBLIC_FP_BUILD: process.env.VERCEL_GIT_COMMIT_SHA || String(Date.now()) },
  // B239: the simulated-data pages are named page.demo.tsx. They are routes only in a build made with
  // NEXT_PUBLIC_DEMO_PAGES=1; any other build has no such route (a real 404) and does not ship their code.
  // Without the flag the two addresses would fall into /employees/[id] (answer 200), so they are sent to the 404 page.
  ...(process.env.NEXT_PUBLIC_DEMO_PAGES === '1'
    ? { pageExtensions: ['demo.tsx', 'tsx', 'ts', 'jsx', 'js'] }
    : { rewrites: async () => ['demo-10-nguoi', 'demo-vi-tri'].map((name) => ({ source: `/employees/${name}`, destination: '/404' })) }),
  images: {
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 60,
    remotePatterns: [
      {
        protocol: 'http',
        hostname: '**',
      },
      {
        protocol: 'https',
        hostname: '**',
      },
    ],
  },
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production' ? { exclude: ['error', 'warn'] } : false,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  experimental: {
    optimizePackageImports: ['three', '@react-three/fiber', 'gsap'],
  },
};

export default nextConfig;
