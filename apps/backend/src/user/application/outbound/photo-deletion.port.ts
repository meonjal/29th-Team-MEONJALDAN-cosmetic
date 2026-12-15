export type PhotoDeletion = { userId: string; key: string; final: boolean };
export abstract class PhotoDeletionPort {
  abstract claim(keys?: readonly string[]): Promise<PhotoDeletion[]>;
  abstract complete(key: string, final: boolean): Promise<void>;
}
