import { Injectable } from '@nestjs/common';
import { SignJWT } from 'jose';
import {
  accessTokenKey,
  USER_TOKEN_ISSUER,
  USER_TOKEN_AUDIENCE,
} from './access-token.config';
import type { AccessTokenPort } from '../application/outbound/access-token.port';

@Injectable()
export class AccessTokenAdapter implements AccessTokenPort {
  async issue(userId: string) {
    const key = accessTokenKey();
    const expiresIn = 3600;
    const issuedAt = Math.floor(Date.now() / 1000);
    const accessToken = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setIssuer(USER_TOKEN_ISSUER)
      .setAudience(USER_TOKEN_AUDIENCE)
      .setSubject(userId)
      .setIssuedAt(issuedAt)
      .setExpirationTime(issuedAt + expiresIn)
      .sign(key);
    return { accessToken, expiresIn };
  }
}
