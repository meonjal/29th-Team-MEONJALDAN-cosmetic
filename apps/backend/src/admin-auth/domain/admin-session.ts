import { createHash, randomBytes } from 'node:crypto';
export const sessionSeconds = 8 * 3600;
export function digest(token: string) {
  return createHash('sha256').update(token).digest('hex');
}
export function newSession() {
  const token = randomBytes(32).toString('hex');
  return { token, tokenHash: digest(token) };
}
export function allowedPassword(loginId: string, password: string) {
  const length = [...password].length;
  const lower = password.trim().toLowerCase();
  return (
    length >= 10 &&
    length <= 128 &&
    lower.length > 0 &&
    !password.includes('\0') &&
    lower !== loginId &&
    !/^(?:password|qwerty|admin|cosmetic|1234567890|0987654321|letmein|iloveyou)[\d!@#$%]*$/i.test(
      lower,
    ) &&
    !/^(.+)\1{2,}$/u.test(lower)
  );
}
