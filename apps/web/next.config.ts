import type { NextConfig } from 'next';

const apiProxyTarget = (
  process.env.API_PROXY_TARGET ||
  process.env.NEXT_PUBLIC_API_URL ||
  (process.env.NODE_ENV !== 'production' ? 'http://localhost:3001' : '')
)
  .trim()
  .replace(/\/+$/, '');

const nextConfig: NextConfig = {
  transpilePackages: ['@cookies/shared'],
  async rewrites() {
    if (!apiProxyTarget) {
      console.warn(
        'API_PROXY_TARGET belum diatur: semua request /api/* akan gagal.',
      );
      return [];
    }
    return [{ source: '/api/:path*', destination: `${apiProxyTarget}/:path*` }];
  },
};

export default nextConfig;