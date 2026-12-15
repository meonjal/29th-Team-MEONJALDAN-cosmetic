//@ts-check

const backendUrl = process.env.COSMETIC_BACKEND_URL?.replace(/\/$/, '');

/** @type {import('next').NextConfig} */
const nextConfig = {
  // 워크스페이스 패키지는 TS 소스를 그대로 내보내므로 Next가 함께 컴파일한다.
  transpilePackages: ['@cosmetic/api-client', '@cosmetic/design-system'],
  async rewrites() {
    return backendUrl
      ? [{ source: '/api/:path*', destination: `${backendUrl}/api/:path*` }]
      : [];
  },
};

module.exports = nextConfig;
