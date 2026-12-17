import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { and, eq, gt, inArray, sql } from 'drizzle-orm';
import {
  constraintName,
  type WriteAdapter,
} from '../../../app/persistence.module';
import {
  posts,
  postTopics,
  postMedia,
  postProductTags,
  mediaUploads as media,
  brands,
  products,
  productVariants as variants,
} from '../../../app/schema';
import type { PostCommandPort } from '../../application/outbound/post-command.port';
import { PostError, type Post } from '../../domain/post';

@Injectable()
export class PostCommandAdapter implements PostCommandPort {
  constructor(private readonly host: TransactionHost<WriteAdapter>) {}
  lockMedia(userId: string, ids: readonly string[]) {
    // 요청 순서와 무관하게 같은 순서로 잠그고, 정렬 순서는 원래 요청에서 가져온다.
    return this.host.tx
      .select({
        status: media.status,
        mediaType: media.mediaType,
        expired: sql<boolean>`${media.expiresAt} <= clock_timestamp()`,
      })
      .from(media)
      .where(and(eq(media.userId, userId), inArray(media.id, [...ids])))
      .orderBy(media.id)
      .for('update');
  }
  async snapshots(ids: readonly string[]) {
    if (!ids.length) return [];
    return this.host.tx
      .select({
        productVariantId: variants.id,
        brandName: brands.name,
        productName: products.name,
        variantName: sql<
          string | null
        >`case when ${variants.isDefault} then null else ${variants.name} end`,
      })
      .from(variants)
      .innerJoin(products, eq(products.id, variants.productId))
      .innerJoin(brands, eq(brands.id, products.brandId))
      .where(
        and(
          inArray(variants.id, [...ids]),
          eq(variants.isActive, true),
          eq(products.status, 'ACTIVE'),
        ),
      )
      .for('share');
  }
  async save(post: Post) {
    const db = this.host.tx;
    const [result] = await db
      .insert(posts)
      .values({ id: post.id, userId: post.userId, content: post.content })
      .returning({ id: posts.id, createdAt: posts.createdAt });
    try {
      await db
        .insert(postTopics)
        .values(
          post.topicIds.map((interestId) => ({ postId: post.id, interestId })),
        );
    } catch (error) {
      if (constraintName(error, '23503') === 'post_topics_interest_fk')
        throw new PostError(
          'POST_TOPIC_NOT_FOUND',
          '선택한 주제를 찾을 수 없습니다.',
        );
      throw error;
    }
    await db
      .insert(postMedia)
      .values(post.media.map((item) => ({ ...item, postId: post.id })));
    if (post.productTags.length)
      await db
        .insert(postProductTags)
        .values(post.productTags.map((item) => ({ ...item, postId: post.id })));
    return result;
  }
  async attach(userId: string, ids: readonly string[]) {
    // 잠금 대기 중 만료될 수 있으므로 트랜잭션 시작 시각 대신 실제 갱신 시각으로 확인한다.
    const rows = await this.host.tx
      .update(media)
      .set({ status: 'ATTACHED', updatedAt: new Date() })
      .where(
        and(
          eq(media.userId, userId),
          inArray(media.id, [...ids]),
          eq(media.status, 'READY'),
          gt(media.expiresAt, sql`clock_timestamp()`),
        ),
      )
      .returning({ id: media.id });
    return rows.length;
  }
}
