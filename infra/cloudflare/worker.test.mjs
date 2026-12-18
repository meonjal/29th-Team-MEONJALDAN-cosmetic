import test from 'node:test';
import assert from 'node:assert/strict';
import admin from './admin-api/worker.mjs';
import user from './user-api/worker.mjs';

const origin = 'https://example.workers.dev';
for (const [worker, binding, route, cookie] of [
  [
    admin,
    'COSMETIC_ADMIN_API',
    '/api/admin/auth/login',
    'cosmetic_admin_session=admin',
  ],
  [user, 'COSMETIC_USER_API', '/api/auth/kakao', 'cosmetic_session=user'],
]) {
  test(
    binding +
      ' forwards only its own VPC binding and preserves request and redirect',
    async () => {
      const upstream = new Response(null, {
        status: 303,
        headers: { Location: '/callback', 'Set-Cookie': cookie },
      });
      const env = {
        [binding]: {
          async fetch(req, options) {
            assert.equal(
              req.url,
              'http://example.workers.dev' + route + '?a=1',
            );
            assert.equal(req.method, 'POST');
            assert.equal(await req.text(), 'payload');
            assert.equal(req.headers.get('cookie'), cookie);
            assert.equal(req.headers.get('x-csrf-protection'), '1');
            assert.equal(req.headers.get('x-admin-api-key'), null);
            assert.equal(options.redirect, 'manual');
            return upstream;
          },
        },
      };
      const request = new Request(origin + route + '?a=1', {
        method: 'POST',
        body: 'payload',
        headers: {
          Cookie: cookie,
          'X-CSRF-Protection': '1',
          'X-Admin-Api-Key': 'untrusted',
        },
      });
      assert.equal(await worker.fetch(request, env), upstream);
    },
  );
  for (const path of ['/health/liveness', '/health/readiness']) {
    test(binding + ' ' + path, async () => {
      const response = await worker.fetch(new Request(origin + path), {
        [binding]: { fetch: () => new Response(binding) },
      });
      assert.equal(await response.text(), binding);
    });
  }
}
for (const [worker, paths] of [
  [
    user,
    [
      '/api/admin',
      '/api/admin/',
      '/api/admin/auth/me',
      '/API/ADMIN',
      '/api/%61dmin',
      '/api/admin%2fauth',
      '/api//admin',
      '/api/x/../admin',
    ],
  ],
  [
    admin,
    [
      '/api',
      '/api/brands',
      '/api/users/me/profile',
      '/api/administrator',
      '/api/admin-other',
      '/api/admin/../users',
      '/health/private',
    ],
  ],
]) {
  for (const path of paths)
    test('deny ' + path + ' without upstream', async () => {
      assert.equal(
        (await worker.fetch(new Request(origin + path), {})).status,
        404,
      );
    });
}

const swaggerPaths = [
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
];
for (const method of ['GET', 'HEAD']) {
  test(
    'admin Swagger ' + method + ' forwards UI, assets and specifications',
    async () => {
      for (const path of swaggerPaths) {
        const response = await admin.fetch(
          new Request(origin + path + '?v=1', { method }),
          {
            COSMETIC_ADMIN_API: {
              fetch(req) {
                assert.equal(req.method, method);
                assert.equal(
                  req.url,
                  'http://example.workers.dev' + path + '?v=1',
                );
                return new Response(null, { status: 200 });
              },
            },
          },
        );
        assert.equal(response.status, 200, path);
      }
    },
  );
}
test('admin Swagger rejects writes and unrelated paths', async () => {
  for (const path of swaggerPaths) {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      assert.equal(
        (await admin.fetch(new Request(origin + path, { method }), {})).status,
        404,
      );
    }
  }
  for (const path of [
    '/docs-admin',
    '/docs-json/other',
    '/docs/private',
    '/docs/../api/users',
    '/docs/swagger-ui-init.js.map',
  ]) {
    assert.equal(
      (await admin.fetch(new Request(origin + path), {})).status,
      404,
    );
  }
});
