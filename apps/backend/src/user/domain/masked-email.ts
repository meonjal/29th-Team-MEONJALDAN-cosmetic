export function maskEmail(email: string | null): string | null {
  if (!email || !/^[^@\s]+@[^@\s]+$/.test(email)) return null;
  const [local, domain] = email.split('@');
  const chars = Array.from(local);
  return (
    chars.slice(0, Math.min(3, chars.length - 1)).join('') + '***@' + domain
  );
}
