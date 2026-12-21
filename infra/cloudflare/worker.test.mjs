import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import admin from './admin-api/worker.mjs';
import user from './user-api/worker.mjs';

const origin = 'https://example.workers.dev';
for (const [worker, binding, route, cookie] of [
  [
    admin,
    'COSMETIC_ADMIN_API',
    '/api/auth/login',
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
      '/api/auth/me',
      '/api/admins',
      '/api/products',
      '/api/product-categories',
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
      '/api/admin/auth/me',
      '/api/auth/kakao',
      '/api/auth/kakao/callback',
      '/api',
      '/api/brands',
      '/api/users/me/profile',
      '/api/users/id',
      '/api/administrator',
      '/api/admin-other',
      '/api/admin/../users/me/account',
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
    '/docs/../api/users/me/profile',
    '/docs/swagger-ui-init.js.map',
  ]) {
    assert.equal(
      (await admin.fetch(new Request(origin + path), {})).status,
      404,
    );
  }
});

for (const resource of ['brands', 'interests']) {
  test(resource + ' separates reads and writes by service', async () => {
    const url = origin + '/api/' + resource;
    for (const method of ['GET', 'HEAD', 'POST', 'PATCH', 'DELETE']) {
      const read = method === 'GET' || method === 'HEAD';
      const request = new Request(
        url + (['PATCH', 'DELETE'].includes(method) ? '/id' : ''),
        { method },
      );
      const env = {
        COSMETIC_ADMIN_API: { fetch: () => new Response('admin') },
        COSMETIC_USER_API: { fetch: () => new Response('user') },
      };
      assert.equal(
        await (await (read ? user : admin).fetch(request, env)).text(),
        read ? 'user' : 'admin',
      );
      assert.equal(
        (await (read ? admin : user).fetch(request, {})).status,
        404,
      );
    }
  });
}

test('every OpenAPI operation reaches only its own service', async () => {
  const { paths } = JSON.parse(
    readFileSync(
      new URL('../../apps/backend/openapi.json', import.meta.url),
      'utf8',
    ),
  );
  for (const [path, operations] of Object.entries(paths)) {
    for (const [verb, operation] of Object.entries(operations)) {
      if (!operation.operationId) continue;
      const isAdmin =
        operation.operationId === 'loginAdmin' ||
        operation.security?.some((s) => 'adminSession' in s);
      const req = new Request(
        origin +
          path.replace(/\{[^}]+\}/g, '28c229c8-87dd-4af3-a5a5-2e482a58a0db'),
        {
          method: verb.toUpperCase(),
        },
      );
      const expected = isAdmin ? 'COSMETIC_ADMIN_API' : 'COSMETIC_USER_API';
      const env = { [expected]: { fetch: () => new Response(expected) } };
      assert.equal(
        await (await (isAdmin ? admin : user).fetch(req, env)).text(),
        expected,
        operation.operationId,
      );
      assert.equal(
        (await (isAdmin ? user : admin).fetch(req, {})).status,
        404,
        operation.operationId,
      );
    }
  }
});

test('catalog preflight checks the intended HTTP method', async () => {
  for (const [method, allowed, denied] of [
    ['GET', user, admin],
    ['POST', admin, user],
  ]) {
    const req = new Request(origin + '/api/brands', {
      method: 'OPTIONS',
      headers: { 'Access-Control-Request-Method': method },
    });
    const upstream = { fetch: () => new Response(null, { status: 204 }) };
    assert.equal(
      (
        await allowed.fetch(req, {
          COSMETIC_ADMIN_API: upstream,
          COSMETIC_USER_API: upstream,
        })
      ).status,
      204,
    );
    assert.equal((await denied.fetch(req, {})).status, 404);
  }
});

test('comment routes and preflights reach only the user service', async () => {
  for (const method of ['GET', 'PATCH', 'DELETE']) {
    const path = '/api/posts/id/comments' + (method === 'GET' ? '' : '/id');
    for (const init of [
      { method },
      {
        method: 'OPTIONS',
        headers: { 'Access-Control-Request-Method': method },
      },
    ]) {
      const response = await user.fetch(new Request(origin + path, init), {
        COSMETIC_USER_API: {
          fetch(req) {
            assert.equal(req.method, init.method);
            assert.equal(new URL(req.url).pathname, path);
            return new Response(null, { status: 204 });
          },
        },
      });
      assert.equal(response.status, 204);
      assert.equal(
        (await admin.fetch(new Request(origin + path, init), {})).status,
        404,
      );
    }
  }
});

test('member catalog and following feed reads and preflights only reach the user API', async () => {
  for (const path of [
    '/api/users/me/following-posts',
    '/api/catalog/products',
    '/api/catalog/products/id',
    '/api/catalog/products/id/variants',
    '/api/catalog/product-categories',
  ]) {
    for (const init of [
      { method: 'GET' },
      {
        method: 'OPTIONS',
        headers: { 'Access-Control-Request-Method': 'GET' },
      },
    ]) {
      const url = origin + path + '?limit=1';
      const response = await user.fetch(new Request(url, init), {
        COSMETIC_USER_API: {
          fetch(req) {
            assert.equal(new URL(req.url).pathname, path);
            assert.equal(new URL(req.url).search, '?limit=1');
            assert.equal(req.method, init.method);
            return new Response(null, { status: 204 });
          },
        },
      });
      assert.equal(response.status, 204);
      assert.equal((await admin.fetch(new Request(url, init), {})).status, 404);
    }
  }
});

test('관리자 회원 조회와 사전 요청만 관리자 API로 전달한다', async () => {
  const id = '11111111-1111-4111-8111-111111111111';
  for (const path of [
    '/api/users',
    '/api/users/',
    '/api/users/' + id,
    '/api/users/' + id + '/',
  ]) {
    for (const method of [
      'GET',
      'OPTIONS',
      'POST',
      'PATCH',
      'DELETE',
      'HEAD',
    ]) {
      const init = {
        method,
        headers: { 'Access-Control-Request-Method': 'GET' },
      };
      const req = new Request(origin + path + '?limit=3', init);
      const result = await admin.fetch(req.clone(), {
        COSMETIC_ADMIN_API: {
          fetch(r) {
            assert.equal(new URL(r.url).search, '?limit=3');
            return new Response(null, { status: 204 });
          },
        },
      });
      assert.equal(
        result.status,
        ['GET', 'OPTIONS'].includes(method) ? 204 : 404,
      );
      assert.equal((await user.fetch(req, {})).status, 404);
    }
    assert.equal(
      (
        await admin.fetch(
          new Request(origin + path, {
            method: 'OPTIONS',
            headers: { 'Access-Control-Request-Method': 'PATCH' },
          }),
          {},
        )
      ).status,
      404,
    );
  }
  for (const [method, path] of [
    ['GET', 'me/profile'],
    ['POST', 'social-login'],
    ['POST', 'logout'],
    ['GET', id + '/profile'],
    ['PUT', id + '/follow'],
    ['GET', id + '/followers'],
    ['GET', id + '/followings'],
    ['GET', id + '/posts'],
  ]) {
    const req = new Request(origin + '/api/users/' + path, { method });
    assert.equal((await admin.fetch(req.clone(), {})).status, 404);
    assert.equal(
      (
        await user.fetch(req, {
          COSMETIC_USER_API: {
            fetch: () => new Response(null, { status: 204 }),
          },
        })
      ).status,
      204,
    );
  }
});
