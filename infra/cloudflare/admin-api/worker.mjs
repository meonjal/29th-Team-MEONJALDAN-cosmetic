import { denied, forward } from '../upstream.mjs';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (
      !/^\/api\/admin(?:\/|$)/.test(url.pathname) &&
      !/^\/health\/(?:liveness|readiness)$/.test(url.pathname)
    )
      return denied();
    return forward(request, url, env.COSMETIC_ADMIN_API);
  },
};
