export abstract class SessionPort {
  abstract issue(
    userId: string,
  ): Promise<{ sessionId: string; expiresIn: number }>;
  abstract findUser(sessionId: string): Promise<string | undefined>;
  abstract revoke(sessionId: string): Promise<void>;
}
