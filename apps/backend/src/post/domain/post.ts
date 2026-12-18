import { randomUUID } from 'node:crypto';

export class PostError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
type PlacementInput = { mediaUploadId: string; x: number; y: number };
const invalidPlacement = () =>
  new PostError(
    'POST_INVALID_TAG_PLACEMENT',
    '첨부한 사진 한 장과 0~1 사이의 소수점 이하 6자리 이내 좌표를 지정하세요.',
  );
export class TagPosition {
  constructor(
    readonly x: number,
    readonly y: number,
  ) {
    for (const value of [x, y]) {
      if (
        !Number.isFinite(value) ||
        value < 0 ||
        value > 1 ||
        Number(value.toFixed(6)) !== value
      )
        throw invalidPlacement();
    }
  }
}
export type PostProductTagPlacement = {
  readonly postMediaId: string;
  readonly position: TagPosition;
};
export type TagInput = {
  placement?: PlacementInput | null;
  productVariantId?: string;
  brandName?: string;
  productName?: string;
  variantName?: string;
};
export type Snapshot = {
  productVariantId: string | null;
  brandName: string;
  productName: string;
  variantName: string | null;
};
type Product = { productVariantId: string } | Snapshot;
type Tag = {
  product: Product;
  placement: { mediaUploadId: string; position: TagPosition } | null;
};
const invalidTag = () =>
  new PostError(
    'POST_INVALID_PRODUCT_TAG',
    '상품 옵션 ID 또는 직접 입력한 상품 정보를 확인하세요.',
  );
function label(value: unknown, max: number) {
  if (typeof value !== 'string') throw invalidTag();
  const name = value.trim();
  if (!name || name.includes('\0') || Array.from(name).length > max)
    throw invalidTag();
  return name;
}
function uuid(value: string) {
  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    )
  );
}
function normalizeTags(tags: readonly TagInput[]): Tag[] {
  if (!Array.isArray(tags) || tags.length > 20)
    throw new PostError(
      'POST_INVALID_PRODUCT_TAG_COUNT',
      '상품은 최대 20개까지 태그할 수 있습니다.',
    );
  const seen = new Set<string>();
  return tags.map((tag: TagInput) => {
    if (!tag || typeof tag !== 'object' || Array.isArray(tag))
      throw invalidTag();
    const { productVariantId, brandName, productName, variantName } = tag;
    let normalized: Product;
    if (productVariantId !== undefined) {
      if (
        !uuid(productVariantId) ||
        brandName !== undefined ||
        productName !== undefined ||
        variantName !== undefined
      )
        throw invalidTag();
      normalized = { productVariantId: productVariantId.toLowerCase() };
    } else {
      normalized = {
        productVariantId: null,
        brandName: label(brandName, 40),
        productName: label(productName, 200),
        variantName: variantName === undefined ? null : label(variantName, 100),
      };
    }
    const key = normalized.productVariantId ?? JSON.stringify(normalized);
    if (seen.has(key))
      throw new PostError(
        'POST_DUPLICATE_PRODUCT_TAG',
        '같은 상품 옵션을 중복 태그할 수 없습니다.',
      );
    seen.add(key);
    const point = tag.placement;
    if (point == null) return { product: normalized, placement: null };
    if (!uuid(point.mediaUploadId)) throw invalidPlacement();
    return {
      product: normalized,
      placement: {
        mediaUploadId: point.mediaUploadId.toLowerCase(),
        position: new TagPosition(point.x, point.y),
      },
    };
  });
}
const invalidMediaCount = () =>
  new PostError(
    'POST_INVALID_MEDIA_COUNT',
    '사진과 영상을 합쳐 1~5개까지 첨부할 수 있으며 영상은 최대 1개입니다.',
  );

export class PostDraft {
  readonly content: string | null;
  readonly topicIds: readonly string[];
  readonly mediaUploadIds: readonly string[];
  readonly tags: readonly Tag[];
  constructor(
    content: string | undefined,
    ids: readonly string[],
    topicIds: readonly string[],
    tags: readonly TagInput[] = [],
  ) {
    this.content = content?.trim() || null;
    if (
      this.content &&
      (this.content.includes('\0') || Array.from(this.content).length > 500)
    )
      throw new PostError(
        'POST_INVALID_CONTENT',
        '본문은 최대 500자까지 작성할 수 있습니다.',
      );
    if (!Array.isArray(ids) || ids.length < 1 || ids.length > 5)
      throw invalidMediaCount();
    if (!ids.every(uuid))
      throw new PostError('POST_INVALID_MEDIA', '미디어 ID를 확인하세요.');
    this.mediaUploadIds = ids.map((id) => id.toLowerCase());
    if (new Set(this.mediaUploadIds).size !== ids.length)
      throw new PostError(
        'POST_DUPLICATE_MEDIA',
        '같은 미디어를 중복 첨부할 수 없습니다.',
      );
    if (!Array.isArray(topicIds) || !topicIds.length || !topicIds.every(uuid))
      throw new PostError('POST_INVALID_TOPIC', '주제를 1개 이상 선택하세요.');
    this.topicIds = topicIds.map((id) => id.toLowerCase());
    if (new Set(this.topicIds).size !== this.topicIds.length)
      throw new PostError(
        'POST_DUPLICATE_TOPIC',
        '같은 주제를 중복 선택할 수 없습니다.',
      );
    this.tags = normalizeTags(tags);
    for (const { placement } of this.tags) {
      if (placement && !this.mediaUploadIds.includes(placement.mediaUploadId))
        throw invalidPlacement();
    }
  }
  validateMediaTypes(
    media: readonly { id: string; mediaType: 'IMAGE' | 'VIDEO' }[],
  ) {
    for (const { placement } of this.tags) {
      if (
        placement &&
        !media.some(
          (m) => m.id === placement.mediaUploadId && m.mediaType === 'IMAGE',
        )
      )
        throw invalidPlacement();
    }
    if (media.filter((item) => item.mediaType === 'VIDEO').length > 1)
      throw invalidMediaCount();
  }
  get variantIds() {
    return this.tags.flatMap((t) =>
      t.product.productVariantId ? [t.product.productVariantId] : [],
    );
  }
}
export class Post {
  readonly id = randomUUID();
  private constructor(
    readonly userId: string,
    readonly content: string | null,
    readonly topicIds: readonly string[],
    readonly media: readonly PostMedia[],
    readonly productTags: readonly PostProductTag[],
  ) {}
  /** 잠금 후 확인한 상태에서 최초 삭제일 때만 쓰기를 수행한다. */
  static delete(
    post: { userId: string; deletedAt: Date | null } | undefined,
    actorId: string,
  ) {
    if (!post || (post.deletedAt && post.userId !== actorId))
      throw new PostError('POST_NOT_FOUND', '게시글을 찾을 수 없습니다.');
    if (post.userId !== actorId)
      throw new PostError(
        'POST_FORBIDDEN',
        '본인 게시글만 삭제할 수 있습니다.',
      );
    return post.deletedAt === null;
  }
  static publish(
    userId: string,
    draft: PostDraft,
    snapshots: readonly Snapshot[],
  ) {
    const catalog = new Map(snapshots.map((s) => [s.productVariantId, s]));
    const media = draft.mediaUploadIds.map((mediaUploadId, sortOrder) => ({
      id: randomUUID(),
      mediaUploadId,
      sortOrder,
    }));
    const attached = new Map(media.map((m) => [m.mediaUploadId, m.id]));
    const tags = draft.tags.map(({ product: tag, placement }, sortOrder) => {
      const snapshot =
        'brandName' in tag ? tag : catalog.get(tag.productVariantId);
      if (!snapshot)
        throw new PostError(
          'POST_PRODUCT_VARIANT_NOT_FOUND',
          '선택 가능한 상품 옵션을 찾을 수 없습니다.',
        );
      const postMediaId = placement && attached.get(placement.mediaUploadId);
      if (placement && !postMediaId) throw invalidPlacement();
      return {
        id: randomUUID(),
        sortOrder,
        ...snapshot,
        placement:
          placement && postMediaId
            ? { postMediaId, position: placement.position }
            : null,
      };
    });
    return new Post(userId, draft.content, draft.topicIds, media, tags);
  }
}
type PostMedia = { id: string; mediaUploadId: string; sortOrder: number };
type PostProductTag = Snapshot & {
  placement: PostProductTagPlacement | null;
  id: string;
  sortOrder: number;
};
