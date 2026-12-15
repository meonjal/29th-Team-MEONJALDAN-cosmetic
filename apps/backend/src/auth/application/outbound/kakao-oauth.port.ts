export abstract class KakaoOAuthPort {
  abstract webOrigin(): string;
  abstract authorize(flow: string, rawNonce: string): string;
  abstract exchange(
    code: string,
    state: string,
    flow: string,
  ): Promise<{
    idToken: string;
    accessToken: string;
  }>;
}
