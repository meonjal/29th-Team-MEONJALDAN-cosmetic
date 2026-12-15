export default {
  async fetch(request, env) {
    const originUrl = new URL(request.url);
    const admin = /^\/api\/admin(?:\/|$)/.test(originUrl.pathname);
    const service = admin ? env.COSMETIC_ADMIN_API : env.COSMETIC_USER_API;
    originUrl.protocol = 'http:';
    const upstream = new Request(originUrl, request);
    if (!admin) upstream.headers.delete('X-Admin-Api-Key');
    return service.fetch(upstream, { redirect: 'manual' });
  },
};
