export type PostDetail = {
  id: string;
  createdAt: Date;
  content: string | null;
  author: {
    id: string;
    nickname: string | null;
    profileImageUrl: string | null;
  };
  topics: { id: string; name: string }[];
  media: {
    id: string;
    mediaType: 'IMAGE' | 'VIDEO';
    width: number;
    height: number;
    durationMs: number | null;
    url: string;
    thumbnailUrl: string | null;
  }[];
  productTags: {
    id: string;
    productVariantId: string | null;
    brandId: string | null;
    brandName: string;
    productName: string;
    variantName: string | null;
    placement: { postMediaId: string; x: number; y: number } | null;
  }[];
  likeCount: number;
  commentCount: number;
  viewer: {
    isAuthor: boolean;
    hasLiked: boolean;
    hasBookmarked: boolean;
    isFollowingAuthor: boolean;
  };
};
export abstract class GetPostDetailUseCase {
  abstract get(postId: string, viewerId: string): Promise<PostDetail>;
}
