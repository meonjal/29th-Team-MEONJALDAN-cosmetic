import { MediaUpload, type MediaType } from '../../domain/media-upload';
export class IssueMedia {
  readonly upload: MediaUpload;
  constructor(userId: string, contentType: string, length: number) {
    this.upload = MediaUpload.issue(userId, contentType, length);
  }
}
export type ReadyMedia = {
  uploadId: string;
  mediaType: MediaType;
  fileSize: number;
  width: number;
  height: number;
  durationMs: number | null;
  status: 'READY';
};
export abstract class MediaUseCase {
  abstract issue(command: IssueMedia): Promise<{
    uploadId: string;
    objectKey: string;
    uploadUrl: string;
    expiresInSeconds: number;
  }>;
  abstract complete(userId: string, id: string): Promise<ReadyMedia>;
}
