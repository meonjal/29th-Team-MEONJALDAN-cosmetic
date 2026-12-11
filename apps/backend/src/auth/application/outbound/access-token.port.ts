export abstract class AccessTokenPort {
  abstract issue(
    userId: string,
  ): Promise<{ accessToken: string; expiresIn: number }>;
}
