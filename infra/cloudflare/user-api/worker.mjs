import { adminRoute, adminUserPath } from '../api-routes.mjs';
import { denied, forward } from '../upstream.mjs';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // Reject ambiguous API prefixes before forwarding to Nest.
    if (
      adminUserPath(url.pathname) ||
      adminRoute(url.pathname.toLowerCase(), request) ||
      /^\/api\/+admin(?:\/|$)/i.test(url.pathname) ||
      /^\/api\/[^/]*%/i.test(url.pathname)
    )
      return denied();
    return forward(request, url, env.COSMETIC_USER_API);
  },
};
