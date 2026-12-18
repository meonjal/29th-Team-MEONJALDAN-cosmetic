import { catalogCategories } from '../../../app/catalog-categories';
import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { and, eq, gt, inArray, sql } from 'drizzle-orm';
import {
  lockReferences,
  requireUser,
  type WriteAdapter,
} from '../../../app/persistence.module';
import {
  storageObjectDeletions,
  interests,
  posts,
  postTopics,
  postMedia,
  postProductTags,
  mediaUploads as media,
  brands,
  products,
  productCategories,
  productVariants as variants,
} from '../../../app/schema';
import type { PostCommandPort } from '../../application/outbound/post-command.port';
import type { Post } from '../../domain/post';

@Injectable()
export class PostCommandAdapter implements PostCommandPort {
  constructor(private readonly host: TransactionHost<WriteAdapter>) {}
  async lockPost(postId: string, userId: string) {
    const tx = this.host.tx;
    await requireUser(tx, userId);
    const [row] = await tx
      .select({ userId: posts.userId, deletedAt: posts.deletedAt })
      .from(posts)
      .where(eq(posts.id, postId))
      .for('update');
    return row;
  }
  async attachedFiles(postId: string, userId: string) {
    const rows = await this.host.tx
      .select({
        objectKey: media.objectKey,
        mediaType: media.mediaType,
        thumbnailObjectKey: media.thumbnailObjectKey,
      })
      .from(postMedia)
      .leftJoin(
        media,
        and(
          eq(media.id, postMedia.mediaUploadId),
          eq(media.userId, userId),
          eq(media.status, 'ATTACHED'),
        ),
      )
      .where(eq(postMedia.postId, postId));
    return rows.map(({ objectKey, mediaType, thumbnailObjectKey }) => {
      if (!objectKey || !mediaType)
        throw new Error('게시글 미디어 참조가 올바르지 않습니다.');
      return { objectKey, mediaType, thumbnailObjectKey };
    });
  }
  async markDeleted(postId: string, userId: string, keys: string[]) {
    const tx = this.host.tx;
    await tx
      .update(posts)
      .set({
        content: null,
        deletedAt: sql`statement_timestamp()`,
        updatedAt: sql`statement_timestamp()`,
      })
      .where(eq(posts.id, postId));
    await tx
      .insert(storageObjectDeletions)
      .values(keys.map((key) => ({ key, userId })));
  }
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
    const readLinks = async () =>
      (
        await db.execute<{
          productVariantId: string;
          productId: string;
          brandId: string;
          path: string[];
          brandName: string;
          productName: string;
          variantName: string | null;
        }>(sql`${catalogCategories}
      SELECT v.id AS "productVariantId", p.id AS "productId", p.brand_id AS "brandId", c.ids AS path,
        b.name AS "brandName", p.name AS "productName",
        CASE WHEN NOT v.is_default THEN v.name END AS "variantName"
      FROM product_variants v
      JOIN products p ON p.id=v.product_id
      JOIN brands b ON b.id=p.brand_id
      JOIN catalog_categories c ON c.id=p.category_id AND c.leaf
      WHERE v.id=ANY(${sql.param(ids)}::uuid[]) AND v.is_active AND p.status='ACTIVE'
      ORDER BY v.id`)
      ).rows;
    const links = await readLinks();
    if (
      links.length !== ids.length ||
      !(await lockReferences(
        db,
        brands,
        links.map((link) => link.brandId),
      )) ||
      !(await lockReferences(
        db,
        productCategories,
        links.flatMap((link) => link.path),
      )) ||
      !(await lockReferences(
        db,
        products,
        links.map((link) => link.productId),
      )) ||
      !(await lockReferences(db, variants, ids))
    )
      return [];
    // 잠금을 기다리는 동안 분류 경로가 바뀌거나 비활성화된 경우 발행을 중단한다.
    const locked = await readLinks();
    if (
      locked.length !== links.length ||
      locked.some((row, i) => {
        const prev = links[i];
        return (
          row.productVariantId !== prev.productVariantId ||
          row.brandId !== prev.brandId ||
          row.productId !== prev.productId ||
          row.path.join() !== prev.path.join()
        );
      })
    )
      return [];
    return locked.map(
      ({ productVariantId, brandName, productName, variantName }) => ({
        productVariantId,
        brandName,
        productName,
        variantName,
      }),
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
