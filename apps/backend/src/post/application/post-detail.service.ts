import { Injectable, Logger } from '@nestjs/common';
import {
  InvalidMedia,
  ReadPostMediaUseCase,
} from '../../post-media/application';
import {
  ReadProfilePhotosUseCase,
  InvalidPhotoKey,
} from '../../user/application';
import { StorageUnavailable } from '../../storage/application';
import { PostError } from '../domain/post';
import type {
  GetPostDetailUseCase,
  PostDetail,
} from './inbound/get-post-detail.usecase';
import { PostDetailQueryPort } from './outbound/post-detail-query.port';

@Injectable()
export class PostDetailService implements GetPostDetailUseCase {
  constructor(
    private readonly query: PostDetailQueryPort,
    private readonly files: ReadPostMediaUseCase,
    private readonly profiles: ReadProfilePhotosUseCase,
  ) {}
  async get(postId: string, viewerId: string): Promise<PostDetail> {
    const row = await this.query.findById(postId, viewerId);
    const missing = () =>
      new PostError('POST_NOT_FOUND', '게시글을 찾을 수 없습니다.');
    if (!row) throw missing();
    const { author, profileKey, media, productTags, topics, ...post } = row;
    try {
      if (
        !topics.length ||
        topics.some((t) => !t.id) ||
        !media.length ||
        media.length > 5
      )
        throw new InvalidMedia();
      for (const tag of productTags) {
        const point = tag.placement;
        if (
          point &&
          !media.some(
            (m) => m.id === point.postMediaId && m.mediaType === 'IMAGE',
          )
        )
          throw new InvalidMedia();
        if (tag.productVariantId && !tag.brandId)
          Logger.error('게시글 상품 참조 누락', 'PostDetailService');
      }
      const files = media.map((item) => {
        if (!item.objectKey) throw new InvalidMedia();
        return {
          objectKey: item.objectKey,
          thumbnailObjectKey: item.thumbnailObjectKey,
          mediaType: item.mediaType,
        };
      });
      const urls = await this.files.read(author.id, files);
      const profileImageUrl =
        author.profileImageUrl ??
        (profileKey
          ? (await this.profiles.readUrls(author.id, [profileKey]))[0]
          : null);
      return {
        ...post,
        author: { ...author, profileImageUrl },
        topics,
        productTags,
        media: media.map(({ id, mediaType, width, height, durationMs }, i) => ({
          id,
          mediaType,
          width,
          height,
          durationMs,
          ...urls[i],
        })),
      };
    } catch (error) {
      if (error instanceof InvalidMedia || error instanceof InvalidPhotoKey) {
        Logger.error('게시글 첨부 또는 참조 무결성 위반', 'PostDetailService');
        throw missing();
      }
      if (error instanceof StorageUnavailable)
        throw new PostError(
          'STORAGE_UNAVAILABLE',
          '미디어 주소를 발급할 수 없습니다.',
        );
      throw error;
    }
  }
}
