export default {
  async fetch(request, env) {
    const originUrl = new URL(request.url);
    originUrl.protocol = 'http:';

    return env.COSMETIC_GATEWAY.fetch(new Request(originUrl, request), {
      redirect: 'manual',
    });
  },
};
