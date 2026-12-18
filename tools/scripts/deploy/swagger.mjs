import assert from 'node:assert/strict';

export function checkSwagger(project, spec, html) {
  assert.ok(['user', 'admin'].includes(project));
  const title =
    project === 'admin' ? 'Cosmetic Admin API' : 'Cosmetic User API';
  const route = project === 'admin' ? '/api/auth/me' : '/api/brands';
  assert.equal(spec.info.title, title);
  assert.ok(spec.paths[route]?.get, 'Missing GET ' + route);
  assert.ok(
    html.includes(`class="title">${title}<`),
    'Unexpected Swagger UI title',
  );
  const rendered = new Set(
    Array.from(html.matchAll(/data-path="([^"]+)"/g), (match) => match[1]),
  );
  for (const path of Object.keys(spec.paths)) {
    assert.ok(rendered.has(path), 'Swagger UI did not render ' + path);
  }
}
