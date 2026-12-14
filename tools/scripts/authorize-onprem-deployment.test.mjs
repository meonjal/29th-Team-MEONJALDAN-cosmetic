import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { test } from 'node:test';
import { authorizeDeployment } from './authorize-onprem-deployment.mjs';

const repository = 'Example/Project';
const { publicKey, privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
});
const getKeys = async () => [
  { ...publicKey.export({ format: 'jwk' }), kid: 'test-key' },
];
const now = Math.floor(Date.now() / 1000);
const claims = {
  iss: 'https://token.actions.githubusercontent.com',
  aud: 'cosmetic-onprem-deployment',
  repository,
  workflow_ref: `${repository}/.github/workflows/frontend-cd.yml@refs/heads/main`,
  ref: 'refs/heads/main',
  event_name: 'workflow_dispatch',
  runner_environment: 'github-hosted',
  run_id: '123',
  run_attempt: '1',
  sha: 'a'.repeat(40),
  nbf: now - 5,
  exp: now + 60,
};

function token(overrides = {}) {
  const encode = (value) =>
    Buffer.from(JSON.stringify(value)).toString('base64url');
  const content = `${encode({ alg: 'RS256', kid: 'test-key' })}.${encode({ ...claims, ...overrides })}`;
  return `Bearer ${content}.${sign('RSA-SHA256', Buffer.from(content), privateKey).toString('base64url')}`;
}

test('authenticates the approved hosted deployment workflow', async () => {
  assert.deepEqual(await authorizeDeployment(token(), repository, getKeys), {
    workflow: 'frontend-cd.yml',
    run: '123',
    attempt: '1',
    sha: claims.sha,
  });
});

test('rejects untrusted claims and invalid signatures', async () => {
  for (const [field, value] of Object.entries({
    aud: 'another-origin',
    repository: 'Other/Project',
    workflow_ref: `${repository}/.github/workflows/frontend-ci.yml@refs/heads/main`,
    ref: 'refs/heads/preview',
    event_name: 'pull_request',
    runner_environment: 'self-hosted',
    exp: now - 1,
  })) {
    assert.equal(
      await authorizeDeployment(token({ [field]: value }), repository, getKeys),
      null,
      field,
    );
  }
  const invalidSignature = token().replace(/\.[^.]+$/, '.invalid');
  assert.equal(
    await authorizeDeployment(invalidSignature, repository, getKeys),
    null,
  );
  assert.equal(await authorizeDeployment(undefined, repository, getKeys), null);
});
