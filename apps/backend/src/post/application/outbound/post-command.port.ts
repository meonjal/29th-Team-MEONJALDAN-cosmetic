import type { Post, Snapshot } from '../../domain/post';
export abstract class PostCommandPort {
  abstract lockPost(
    postId: string,
    userId: string,
  ): Promise<{ userId: string; deletedAt: Date | null } | undefined>;
  abstract attachedFiles(
    postId: string,
    userId: string,
  ): Promise<
    {
      objectKey: string;
      mediaType: 'IMAGE' | 'VIDEO';
      thumbnailObjectKey: string | null;
    }[]
  >;
  abstract markDeleted(
    postId: string,
    userId: string,
    keys: string[],
  ): Promise<void>;
  abstract lockAuthorAndTopics(
    userId: string,
    ids: readonly string[],
  ): Promise<boolean>;
  abstract lockMedia(
    userId: string,
    ids: readonly string[],
  ): Promise<
    {
      id: string;
      status: string;
      expired: boolean;
      mediaType: 'IMAGE' | 'VIDEO';
    }[]
  >;
  abstract snapshots(ids: readonly string[]): Promise<Snapshot[]>;
  abstract save(post: Post): Promise<{ id: string; createdAt: Date }>;
  abstract attach(userId: string, ids: readonly string[]): Promise<number>;
}
