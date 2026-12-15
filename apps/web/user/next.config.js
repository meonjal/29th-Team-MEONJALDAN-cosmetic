//@ts-check

/** @type {import('next').NextConfig} */
const nextConfig = {
  // 워크스페이스 패키지는 TS 소스를 그대로 내보내므로 Next가 함께 컴파일한다.
  allowedDevOrigins: ['127.0.0.1'],
  logging: { incomingRequests: { ignore: [/^\/callback(?:\?|$)/] } },
  async rewrites() {
    const apiOrigin =
      process.env.API_ORIGIN ||
      process.env.COSMETIC_BACKEND_URL ||
      'http://localhost:3000';
    return [
      { source: '/auth/kakao', destination: apiOrigin + '/api/auth/kakao' },
      {
        source: '/callback',
        destination: apiOrigin + '/api/auth/kakao/callback',
      },
      { source: '/api/:path*', destination: apiOrigin + '/api/:path*' },
    ];
  },
  transpilePackages: ['@cosmetic/api-client'],
};

module.exports = nextConfig;
