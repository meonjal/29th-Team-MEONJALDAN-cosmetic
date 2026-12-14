import { createPublicKey, verify } from 'node:crypto';

const issuer = 'https://token.actions.githubusercontent.com';
const audience = 'cosmetic-onprem-deployment';

export async function authorizeDeployment(authorization, repository, getKeys) {
  const token = /^Bearer ([\w.-]+)$/i.exec(authorization ?? '')?.[1];
  const parts = token?.split('.');
  if (parts?.length !== 3 || token.length > 8192) return null;

  const [headerPart, payloadPart, signaturePart] = parts;
  const decode = (part) => JSON.parse(Buffer.from(part, 'base64url'));
  let header;
  let claims;
  try {
    header = decode(headerPart);
    claims = decode(payloadPart);
  } catch {
    return null;
  }

  const workflow = ['frontend-cd.yml', 'backend-cd.yml'].find(
    (file) =>
      claims?.workflow_ref ===
      `${repository}/.github/workflows/${file}@refs/heads/main`,
  );
  const now = Math.floor(Date.now() / 1000);
  if (
    header?.alg !== 'RS256' ||
    typeof header.kid !== 'string' ||
    !workflow ||
    claims.iss !== issuer ||
    claims.aud !== audience ||
    claims.repository !== repository ||
    claims.ref !== 'refs/heads/main' ||
    claims.event_name !== 'workflow_dispatch' ||
    claims.runner_environment !== 'github-hosted' ||
    !/^[0-9]+$/.test(claims.run_id) ||
    !/^[0-9]+$/.test(claims.run_attempt) ||
    !/^[a-f0-9]{40}$/.test(claims.sha) ||
    !Number.isInteger(claims.exp) ||
    claims.exp <= now ||
    !Number.isInteger(claims.nbf) ||
    claims.nbf > now + 30
  ) {
    return null;
  }

  const keys = await getKeys();
  const jwk = keys.find((key) => key.kid === header.kid && key.kty === 'RSA');
  if (
    !jwk ||
    !verify(
      'RSA-SHA256',
      Buffer.from(`${headerPart}.${payloadPart}`),
      createPublicKey({ key: jwk, format: 'jwk' }),
      Buffer.from(signaturePart, 'base64url'),
    )
  ) {
    return null;
  }
  return {
    workflow,
    run: claims.run_id,
    attempt: claims.run_attempt,
    sha: claims.sha,
  };
}
