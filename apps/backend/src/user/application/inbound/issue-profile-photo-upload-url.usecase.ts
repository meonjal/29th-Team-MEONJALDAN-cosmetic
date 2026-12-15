import { ProfilePhotoUpload } from '../../domain/profile-photo-upload';
export class IssueProfilePhotoUploadCommand {
  readonly object: ProfilePhotoUpload;
  constructor(userId: string, contentType: string, contentLength: number) {
    this.object = ProfilePhotoUpload.create(userId, contentType, contentLength);
  }
}
export abstract class IssueProfilePhotoUploadUrlUseCase {
  abstract execute(command: IssueProfilePhotoUploadCommand): Promise<{
    objectKey: string;
    uploadUrl: string;
    expiresInSeconds: number;
  }>;
}
