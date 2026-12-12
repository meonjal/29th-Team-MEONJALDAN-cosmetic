import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { createRemoteJWKSet, errors, jwtVerify, type JWTPayload } from 'jose';
import {
  InvalidSocialCredential,
  LoginUnavailable,
  type SocialLoginCommand,
} from '../application';
import type {
  SocialIdentityPort,
  VerifiedIdentity,
} from '../application/outbound/social-identity.port';

const MAX_ID_TOKEN_AGE_SECONDS = 10 * 60;

const providers = {
  kakao: {
    issuedAtToleranceSeconds: 5,
    issuer: 'https://kauth.kakao.com',
    keys: createRemoteJWKSet(
      new URL('https://kauth.kakao.com/.well-known/jwks.json'),
    ),
    clientId: 'KAKAO_CLIENT_ID',
  },
  apple: {
    issuedAtToleranceSeconds: 0,
    issuer: 'https://appleid.apple.com',
    keys: createRemoteJWKSet(new URL('https://appleid.apple.com/auth/keys')),
    clientId: 'APPLE_CLIENT_ID',
  },
};

function textClaim(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() && !value.includes('\0')
    ? value.trim()
    : undefined;
}

@Injectable()
export class SocialIdentityAdapter implements SocialIdentityPort {
  async verify(command: SocialLoginCommand): Promise<VerifiedIdentity> {
    const provider = providers[command.provider];
    const audience = process.env[provider.clientId]?.trim();
    if (!audience) throw new LoginUnavailable();

    let payload: JWTPayload;
    try {
      ({ payload } = await jwtVerify(command.idToken, provider.keys, {
        issuer: provider.issuer,
        audience,
        algorithms: ['RS256'],
        requiredClaims: ['sub', 'iat', 'exp', 'nonce'],
      }));
    } catch (error: unknown) {
      if (
        error instanceof errors.JWTInvalid ||
        error instanceof errors.JWTExpired ||
        error instanceof errors.JWTClaimValidationFailed ||
        error instanceof errors.JWSInvalid ||
        error instanceof errors.JWSSignatureVerificationFailed ||
        error instanceof errors.JOSEAlgNotAllowed ||
        error instanceof errors.JWKSNoMatchingKey ||
        error instanceof errors.JOSENotSupported
      ) {
        throw new InvalidSocialCredential();
      }
      if (
        error instanceof errors.JOSEError ||
        error instanceof TypeError ||
        error instanceof DOMException
      )
        throw new LoginUnavailable();
      throw error;
    }

    // 발급 시각에만 공급자별 시차를 적용한다. 만료·사용 시작 시각은 jwtVerify가 검증한다.
    const now = Math.floor(Date.now() / 1000);
    if (
      typeof payload.iat !== 'number' ||
      !Number.isFinite(payload.iat) ||
      payload.iat > now + provider.issuedAtToleranceSeconds ||
      payload.iat < now - MAX_ID_TOKEN_AGE_SECONDS
    ) {
      throw new InvalidSocialCredential();
    }

    const nonceHash = createHash('sha256')
      .update(command.rawNonce)
      .digest('hex');
    const subject = textClaim(payload.sub);
    if (
      payload.nonce !== nonceHash ||
      !subject ||
      subject !== payload.sub ||
      !payload.exp ||
      payload.aud !== audience
    ) {
      throw new InvalidSocialCredential();
    }
    const profile = command.kakaoAccessToken
      ? await this.kakaoProfile(command.kakaoAccessToken, subject)
      : payload;
    return {
      provider: command.provider,
      subject,
      nonceHash,
      expiresAt: new Date(payload.exp * 1000),
      name:
        command.provider === 'apple'
          ? command.appleName
          : (textClaim(profile.name) ?? textClaim(profile.nickname)),
      email: textClaim(profile.email) ?? textClaim(payload.email),
      phoneNumber:
        command.provider === 'kakao'
          ? textClaim(profile.phone_number)
          : undefined,
      profileImageUrl:
        command.provider === 'kakao'
          ? (textClaim(profile.picture) ?? textClaim(payload.picture))
          : undefined,
    };
  }

  private async kakaoProfile(
    token: string,
    subject: string,
  ): Promise<Record<string, unknown>> {
    let profile: unknown;
    try {
      const response = await fetch('https://kapi.kakao.com/v1/oidc/userinfo', {
        headers: { Authorization: 'Bearer ' + token },
        signal: AbortSignal.timeout(5000),
        redirect: 'error',
      });
      if (response.status === 401 || response.status === 403)
        throw new InvalidSocialCredential();
      if (!response.ok) throw new LoginUnavailable();
      profile = await response.json();
    } catch (error: unknown) {
      if (
        error instanceof TypeError ||
        error instanceof DOMException ||
        error instanceof SyntaxError
      )
        throw new LoginUnavailable();
      throw error;
    }
    if (
      !profile ||
      typeof profile !== 'object' ||
      !('sub' in profile) ||
      profile.sub !== subject
    )
      throw new InvalidSocialCredential();
    return profile;
  }
}
