import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { and, eq, gt, inArray, sql } from 'drizzle-orm';
import {
  lockReferences,
  requireUser,
  type WriteAdapter,
} from '../../../app/persistence.module';
import {
  interests,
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
import type { Post } from '../../domain/post';

@Injectable()
export class PostCommandAdapter implements PostCommandPort {
  constructor(private readonly host: TransactionHost<WriteAdapter>) {}
  async lockAuthorAndTopics(userId: string, ids: readonly string[]) {
    await requireUser(this.host.tx, userId);
    return lockReferences(this.host.tx, interests, ids);
  }
  lockMedia(userId: string, ids: readonly string[]) {
    // 요청 순서와 무관하게 같은 순서로 잠그고, 정렬 순서는 원래 요청에서 가져온다.
    return this.host.tx
      .select({
        id: media.id,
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
    const db = this.host.tx;
    // 상위 ID를 먼저 찾고 종류별로 잠근 뒤 연결과 활성 상태를 다시 확인한다.
    const links = await db
      .select({
        id: variants.id,
        productId: variants.productId,
        brandId: products.brandId,
      })
      .from(variants)
      .innerJoin(products, eq(products.id, variants.productId))
      .where(inArray(variants.id, [...ids]));
    if (
      links.length !== ids.length ||
      !(await lockReferences(
        db,
        brands,
        links.map((link) => link.brandId),
      )) ||
      !(await lockReferences(
        db,
        products,
        links.map((link) => link.productId),
      )) ||
      !(await lockReferences(db, variants, ids))
    )
      return [];
    const rows = await db
      .select({
        productId: variants.productId,
        brandId: products.brandId,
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
      );
    return rows.flatMap(({ productId, brandId, ...snapshot }) =>
      links.some(
        (link) =>
          link.id === snapshot.productVariantId &&
          link.productId === productId &&
          link.brandId === brandId,
      )
        ? [snapshot]
        : [],
    );
  }
  async save(post: Post) {
    const db = this.host.tx;
    const [result] = await db
      .insert(posts)
      .values({ id: post.id, userId: post.userId, content: post.content })
      .returning({ id: posts.id, createdAt: posts.createdAt });
    await db
      .insert(postTopics)
      .values(
        post.topicIds.map((interestId) => ({ postId: post.id, interestId })),
      );
    await db
      .insert(postMedia)
      .values(post.media.map((item) => ({ ...item, postId: post.id })));
    if (post.productTags.length)
      await db.insert(postProductTags).values(
        post.productTags.map(({ placement, ...item }) => ({
          ...item,
          postId: post.id,
          postMediaId: placement?.postMediaId ?? null,
          x: placement?.position.x ?? null,
          y: placement?.position.y ?? null,
        })),
      );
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
