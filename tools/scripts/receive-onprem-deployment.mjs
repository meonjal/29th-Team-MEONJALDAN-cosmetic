import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { authorizeDeployment } from './authorize-onprem-deployment.mjs';

const repository = readFileSync(
  new URL('repository', import.meta.url),
  'utf8',
).trim();
const issuer = 'https://token.actions.githubusercontent.com';
const route = '/_onprem/deployments/';
let active;
let keys;
let keysExpireAt = 0;

async function getKeys() {
  const now = Math.floor(Date.now() / 1000);
  if (!keys || keysExpireAt <= now) {
    const response = await fetch(`${issuer}/.well-known/jwks`, {
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok)
      throw new Error('GitHub OIDC signing keys are unavailable');
    keys = (await response.json()).keys;
    keysExpireAt = now + 300;
  }

  return keys;
}

const server = createServer(async (request, response) => {
  function respond(status) {
    response
      .writeHead(status, { 'Cache-Control': 'no-store', 'Content-Length': '0' })
      .end();
  }

  const url = request.url ?? '';
  const id = url.startsWith(route) ? url.slice(route.length) : '';
  if (!/^[1-9][0-9]{0,19}$/.test(id)) return respond(404);
  if (request.method !== 'POST') return respond(405);
  if (
    request.headers['transfer-encoding'] ||
    Number(request.headers['content-length'] ?? 0) !== 0
  ) {
    return respond(400);
  }

  let identity;
  try {
    identity = await authorizeDeployment(
      request.headers.authorization,
      repository,
      getKeys,
    );
  } catch {
    return respond(503);
  }
  if (!identity) return respond(401);

  const key = `${identity.run}:${identity.attempt}:${id}`;
  if (active) return respond(active === key ? 202 : 503);
  active = key;

  const script = fileURLToPath(
    new URL('run-onprem-deployment.sh', import.meta.url),
  );
  const child = spawn(
    '/bin/bash',
    [
      script,
      id,
      identity.run,
      identity.attempt,
      identity.workflow,
      identity.sha,
    ],
    { stdio: ['ignore', 'inherit', 'inherit'] },
  );
  child.once('error', (error) =>
    console.error('Could not start deployment', id, error.message),
  );
  child.once('close', (code) => {
    active = undefined;
    if (code !== 0) console.error('Deployment process failed', id, code);
  });
  return respond(202);
});

server.listen(4310, '127.0.0.1', () =>
  console.log('Waiting for GitHub deployment requests'),
);
