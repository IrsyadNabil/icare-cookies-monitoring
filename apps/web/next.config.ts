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
      throw new Error(
        'API_PROXY_TARGET belum diatur. Variabel ini wajib ada saat build production, mis. API_PROXY_TARGET=http://api:3001',
      );
    }
    return [{ source: '/api/:path*', destination: `${apiProxyTarget}/:path*` }];
  },
};

export default nextConfig;