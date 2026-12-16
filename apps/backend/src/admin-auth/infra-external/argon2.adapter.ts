import { argon2, randomBytes, timingSafeEqual } from 'node:crypto';
import type { PasswordHasherPort } from '../application/outbound/auth.port';
const prefix = '$argon2id$v=19$m=19456,t=2,p=1$';
function derive(password: string, nonce: Buffer) {
  return new Promise<Buffer>((resolve, reject) =>
    argon2(
      'argon2id',
      {
        message: Buffer.from(password.normalize('NFC')),
        nonce,
        memory: 19456,
        passes: 2,
        parallelism: 1,
        tagLength: 32,
      },
      (error, key) => (error ? reject(error) : resolve(key)),
    ),
  );
}
function encode(value: Buffer) {
  return value.toString('base64').replace(/=+$/, '');
}
export class Argon2Adapter implements PasswordHasherPort {
  async hash(password: string) {
    const nonce = randomBytes(16);
    return prefix + encode(nonce) + '$' + encode(await derive(password, nonce));
  }
  async verify(password: string, hash?: string) {
    const [salt, encoded] = hash?.startsWith(prefix)
      ? hash.slice(prefix.length).split('$')
      : [];
    const nonce = salt ? Buffer.from(salt, 'base64') : Buffer.alloc(16);
    const expected = encoded
      ? Buffer.from(encoded, 'base64')
      : Buffer.alloc(32);
    const actual = await derive(password, nonce);
    return (
      expected.length === actual.length &&
      timingSafeEqual(expected, actual) &&
      !!encoded
    );
  }
}
