export class InvalidSampleInput extends Error {
  constructor(
    message: string,
    readonly field?: string,
  ) {
    super(message);
  }
}
export class SampleNotFound extends Error {}
