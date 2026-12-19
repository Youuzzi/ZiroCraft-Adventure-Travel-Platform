import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Rush runs the shared ESLint operation before build.
  eslint: { ignoreDuringBuilds: true },
};

export default nextConfig;
