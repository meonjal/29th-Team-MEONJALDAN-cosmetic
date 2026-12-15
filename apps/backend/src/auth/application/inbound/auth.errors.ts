export class InvalidLoginInput extends Error {
  constructor(readonly field?: string) {
    super();
  }
}
export class InvalidSocialCredential extends Error {}
export class LoginUnavailable extends Error {}
