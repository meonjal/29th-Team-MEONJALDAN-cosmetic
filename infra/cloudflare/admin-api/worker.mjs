import { adminRoute } from '../api-routes.mjs';
import { denied, forward } from '../upstream.mjs';

const swagger = new Set([
  '/docs',
  '/docs/',
  '/docs-json',
  '/docs-yaml',
  '/docs/swagger-ui.css',
  '/docs/swagger-ui-bundle.js',
  '/docs/swagger-ui-standalone-preset.js',
  '/docs/swagger-ui-init.js',
  '/docs/favicon-16x16.png',
  '/docs/favicon-32x32.png',
]);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const readDocs =
      (request.method === 'GET' || request.method === 'HEAD') &&
      swagger.has(url.pathname);
    if (
      !readDocs &&
      !adminRoute(url.pathname, request) &&
      !/^\/health\/(?:liveness|readiness)$/.test(url.pathname)
    )
      return denied();
    return forward(request, url, env.COSMETIC_ADMIN_API);
  },
};
