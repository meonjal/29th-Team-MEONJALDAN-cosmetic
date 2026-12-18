import assert from 'node:assert/strict';
import test from 'node:test';
import { checkSwagger } from './swagger.mjs';

for (const [project, title, path] of [
  ['admin', 'Cosmetic Admin API', '/api/auth/me'],
  ['user', 'Cosmetic User API', '/api/brands'],
]) {
  test(
    project +
      ' Swagger requires its own title, GET operation and rendered paths',
    () => {
      const spec = { info: { title }, paths: { [path]: { get: {} } } };
      const html = `<h1 class="title">${title}<small></small></h1><span data-path="${path}"></span>`;
      checkSwagger(project, spec, html);
      assert.throws(() =>
        checkSwagger(project, spec, html.replace(title, 'Other API')),
      );
      assert.throws(() =>
        checkSwagger(project, spec, html.replace(path, '/api/other')),
      );
      assert.throws(() => checkSwagger(project, { ...spec, paths: {} }, html));
      assert.throws(() =>
        checkSwagger(project, { ...spec, info: { title: 'Other API' } }, html),
      );
    },
  );
}
