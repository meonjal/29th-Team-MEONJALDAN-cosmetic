import type { PostDetail } from '../inbound/get-post-detail.usecase';

export type PostDetailRow = Omit<PostDetail, 'media'> & {
  profileKey: string | null;
  media: (Omit<PostDetail['media'][number], 'url' | 'thumbnailUrl'> & {
    objectKey: string | null;
    thumbnailObjectKey: string | null;
  })[];
};
export abstract class PostDetailQueryPort {
  abstract findById(
    postId: string,
    viewerId: string,
  ): Promise<PostDetailRow | null>;
}
