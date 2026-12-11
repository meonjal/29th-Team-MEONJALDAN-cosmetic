import { LoginUnavailable } from '../application/inbound/auth.errors';

export const USER_TOKEN_ISSUER = 'cosmetic-api';
export const USER_TOKEN_AUDIENCE = 'cosmetic-user';

export function accessTokenKey() {
  const key = Buffer.from(process.env.ACCESS_TOKEN_SECRET ?? '', 'utf8');
  if (key.length < 32) throw new LoginUnavailable();
  return key;
}
