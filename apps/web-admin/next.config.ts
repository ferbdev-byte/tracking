import type { NextConfig } from "next";

const nextConfig = {
  reactStrictMode: false,
  compress: true, // Enable gzip compression
  transpilePackages: ['@tracking/shared-types'],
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
    optimizePackageImports: ['lucide-react', 'three', '@react-three/fiber', 'gsap'],
  },
};

export default nextConfig;
