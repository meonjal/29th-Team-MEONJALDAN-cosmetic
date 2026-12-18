import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkSwagger } from './swagger.mjs';

const [, , project, origin] = process.argv;
const response = await fetch(origin + '/docs-json', {
  redirect: 'error',
  signal: AbortSignal.timeout(15000),
});
assert.equal(response.status, 200);
assert.equal(response.headers.get('x-cosmetic-service'), project + '-api');
const spec = await response.json();
const profile = mkdtempSync(join(tmpdir(), 'cosmetic-chrome-'));
try {
  const html = execFileSync(
    process.env.CHROME_BIN || 'google-chrome',
    [
      '--headless',
      '--no-first-run',
      '--disable-dev-shm-usage',
      '--user-data-dir=' + profile,
      '--dump-dom',
      origin + '/docs',
    ],
    { encoding: 'utf8', timeout: 45000, maxBuffer: 16 * 1024 * 1024 },
  );
  checkSwagger(project, spec, html);
  console.log(
    project,
    'Swagger UI rendered',
    Object.keys(spec.paths).length,
    'paths',
  );
} finally {
  rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
}
