import type { MediaType, MediaUpload } from '../../domain/media-upload';

export type UploadRecord = {
  id: string;
  userId: string;
  mediaType: MediaType;
  contentType: string;
  fileSize: number;
  tempKey: string;
  stagedKeys: string[];
  status: 'PENDING' | 'READY' | 'ATTACHED' | 'FAILED' | 'EXPIRED';
  expiresAt: Date;
  objectKey: string | null;
  thumbnailObjectKey: string | null;
  width: number | null;
  height: number | null;
  durationMs: number | null;
};
export type MediaMetadata = {
  width: number;
  height: number;
  durationMs: number | null;
};
export type Verified = MediaMetadata & {
  objectKey: string;
  thumbnailObjectKey: string | null;
};
export abstract class MediaPort {
  abstract insert(upload: MediaUpload): Promise<void>;
  abstract find(userId: string, id: string): Promise<UploadRecord | undefined>;
  abstract stage(id: string, keys: string[]): Promise<boolean>;
  abstract finish(
    upload: UploadRecord,
    verified: Verified | null,
  ): Promise<UploadRecord | undefined>;
  abstract claimRetired(): Promise<{ key: string; userId: string }[]>;
  abstract finishRetired(key: string): Promise<void>;
  abstract due(): Promise<UploadRecord[]>;
  abstract cleaned(id: string): Promise<void>;
}
export abstract class MediaInspector {
  abstract inspect(
    contentType: string,
    data: Buffer,
  ): Promise<MediaMetadata & { thumbnail?: Buffer }>;
}
