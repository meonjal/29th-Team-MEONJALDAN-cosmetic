import { encodeBrandCursor } from '../../brand/presentation/brand-cursor';
import type { ApiErrorDetail } from './error-response';

type Examples = Record<string, { summary: string; value: unknown }>;
type Responses = Record<string, Examples>;

function success(summary: string, data: unknown): Examples {
  return { success: { summary, value: { data } } };
}
// 대응 안내는 Swagger 선택 목록에만 표시하고 실제 응답 예시는 유지한다.
const resolution: Record<string, string> = {
  USER_UNAUTHORIZED: '회원 로그인 후 다시 시도하세요.',
  ADMIN_UNAUTHORIZED: '관리자 세션을 다시 발급받으세요.',
  ADMIN_LOGIN_FAILED:
    '입력을 확인하고, 5회 연속 실패했다면 다른 관리자에게 잠금 해제를 요청하세요.',
  ADMIN_STATE_CONFLICT: '최신 상태를 조회한 뒤 가능한 작업을 선택하세요.',
  BRAND_CURSOR_INVALID: '커서를 비우고 첫 페이지부터 다시 검색하세요.',
  POST_MEDIA_EXPIRED: '새 업로드 URL을 발급받아 다시 업로드하세요.',
  POST_MEDIA_ALREADY_ATTACHED: '이전 작성 결과를 확인하세요.',
  POST_MEDIA_NOT_READY: 'PUT 및 검증 결과를 확인하세요.',
  POST_MEDIA_NOT_FOUND: '본인에게 발급된 업로드 ID인지 확인하세요.',
  POST_PRODUCT_VARIANT_NOT_FOUND:
    '현재 사용 가능한 상품 옵션을 다시 선택하세요.',
  POST_DUPLICATE_MEDIA: '중복된 업로드 ID를 제거하세요.',
  POST_DUPLICATE_PRODUCT_TAG: '중복된 옵션을 제거하세요.',
  PROFILE_NICKNAME_TAKEN: '다른 별명을 입력하세요.',
  PRODUCT_CATEGORY_UNAVAILABLE: '활성 상태의 최하위 분류를 다시 선택하세요.',
};
function failure(
  code: string,
  message: string,
  fields?: ApiErrorDetail['fields'],
): Examples {
  const error: ApiErrorDetail = { code, message, ...(fields && { fields }) };
  const hint = resolution[code];
  return {
    [code]: {
      summary: code + ' · ' + message + (hint ? ' ' + hint : ''),
      value: { error },
    },
  };
}
function invalid(field: string, message: string): Examples {
  return {
    ['invalid_' + field]: {
      summary: field + ' 필드 검증 오류',
      value: {
        error: {
          code: 'VALIDATION_FAILED',
          message: '입력값을 확인하세요.',
          fields: { [field]: [message] },
        },
      },
    },
  };
}

const invalidId = invalid('id', '올바른 UUID가 필요합니다.');
const invalidName = invalid('name', 'name must be a string');
const invalidLimit = invalid('limit', 'limit must not be greater than 100');
const database = failure('DATABASE_UNAVAILABLE', 'DB 연결이 필요합니다.');
const userAuth = failure('USER_UNAUTHORIZED', '사용자 인증이 필요합니다.');
const followErrors = {
  400: {
    ...invalid('targetUserId', '올바른 UUID가 필요합니다.'),
    ...failure(
      'SELF_FOLLOW_NOT_ALLOWED',
      '자기 자신을 대상으로 지정할 수 없습니다.',
    ),
  },
  401: userAuth,
  503: database,
};
const profileMissing = failure(
  'PROFILE_NOT_FOUND',
  '사용자를 찾을 수 없습니다.',
);
const photoKeyMessage = '사용할 수 없는 사진 키입니다.';
const photoKey = failure('PROFILE_PHOTO_KEY_INVALID', photoKeyMessage, {
  profileImageObjectKeys: [photoKeyMessage],
});
const profileStorage = failure(
  'STORAGE_UNAVAILABLE',
  '사진 저장소를 사용할 수 없습니다.',
);
const profileDependencies = { ...database, ...profileStorage };
const internal = failure(
  'INTERNAL_ERROR',
  '서버에서 요청을 처리하지 못했습니다.',
);

const interest = {
  id: '8344d1e2-4716-4ee1-a371-000000000001',
  name: '립',
  sortOrder: 10,
};
const brand = {
  id: '4d40a9fa-8833-4f30-ba31-000000000001',
  name: '피치룸',
  sortOrder: 10,
};
const userId = '22222222-2222-4222-8222-222222222222';
const objectKey =
  'users/' + userId + '/profile/33333333-3333-4333-8333-333333333333.jpg';
const photo = 'https://images.example.com/profile/01.jpg';

function adminExamples(
  kind: 'BRAND' | 'INTEREST',
  noun: string,
  item: typeof brand,
) {
  const common = {
    401: failure('ADMIN_UNAUTHORIZED', '관리자 인증이 필요합니다.'),
    503: {
      ...database,
    },
  };
  const invalidMessage = noun + ' 이름은 1~40자여야 합니다.';
  const form = {
    ...invalidName,
    ...failure(kind + '_INVALID', invalidMessage, { name: [invalidMessage] }),
  };
  const duplicate = failure(
    kind + '_NAME_CONFLICT',
    '이미 사용 중인 ' + noun + ' 이름입니다.',
  );
  const missing = failure(kind + '_NOT_FOUND', noun + '를 찾을 수 없습니다.');
  return {
    create: {
      ...common,
      201: success(noun + ' 생성', item),
      400: form,
      409: duplicate,
    },
    update: {
      ...common,
      200: success('표시 순서 수정', { ...item, sortOrder: 20 }),
      400: { ...invalidId, ...form },
      404: missing,
      409: duplicate,
    },
    remove: {
      ...common,
      400: invalidId,
      404: missing,
      409: failure(
        kind + '_IN_USE',
        kind === 'BRAND'
          ? '사용자가 선택했거나 상품이 등록된 브랜드는 삭제할 수 없습니다.'
          : '프로필이나 게시글에서 사용 중인 관심사는 삭제할 수 없습니다.',
      ),
    },
  };
}

const brands = adminExamples('BRAND', '브랜드', brand);
const interests = adminExamples('INTEREST', '관심사', interest);
const category = {
  version: 'e09cc923-86dc-42e3-8500-75360e1e255c',
  isEffectivelyActive: true,
  hasProducts: false,
  id: 'a180a1ac-7554-4e0f-ae3a-000000000005',
  parentId: 'a180a1ac-7554-4e0f-ae3a-000000000001',
  name: '크림',
  productType: 'COSMETIC',
  depth: 2,
  isActive: true,
  isLeaf: true,
  sortOrder: 40,
};
const categoryConflicts = {
  ...failure(
    'CATEGORY_VERSION_CONFLICT',
    '분류가 변경되었습니다. 목록을 다시 확인하세요.',
  ),
  ...failure('CATEGORY_PATH_INVALID', '분류 경로가 올바르지 않습니다.'),
};
const catalogAuth = { 401: brands.create[401], 503: brands.create[503] };
const imageKey = 'products/33333333-3333-4333-8333-333333333333.webp';
const productAuth = {
  ...catalogAuth,
  503: {
    ...catalogAuth[503],
    ...failure(
      'STORAGE_UNAVAILABLE',
      '상품 이미지 저장소를 사용할 수 없습니다.',
    ),
  },
};
const admin = {
  id: '939ce989-6875-4c1c-8e39-22df2bde9c36',
  name: '운영자',
  loginId: 'operator',
  status: 'ACTIVE',
  failedLoginCount: 0,
  mustChangePassword: false,
  lastLoginAt: null,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  passwordChangedAt: '2026-01-01T00:00:00Z',
};
const adminTarget = {
  400: invalidId,
  404: failure('ADMIN_NOT_FOUND', '관리자를 찾을 수 없습니다.'),
};
const otherAdmin = failure(
  'ADMIN_SELF_FORBIDDEN',
  '다른 관리자만 처리할 수 있습니다.',
);
const stateChange = {
  ...adminTarget,
  403: otherAdmin,
  409: failure('ADMIN_STATE_CONFLICT', '계정 상태를 확인하세요.'),
};
const adminName = failure('ADMIN_INVALID', '이름을 확인하세요.');
const adminDetail = { 200: success('관리자 정보', admin) };
const settings = {
  version: 1,
  inAppEnabled: true,
  postLikeEnabled: true,
  postCommentEnabled: true,
  newFollowerEnabled: true,
  followedUserPostEnabled: true,
};
const memberIdError = invalid('userId', '올바른 UUID가 필요합니다.');
const viewer = { isMe: false, isFollowing: true };
const followPageExamples = {
  200: {
    last: {
      summary: '마지막 페이지',
      value: {
        data: [
          { userId, nickname: '오늘의립', profileImageUrl: photo, viewer },
        ],
        pagination: { nextCursor: null },
      },
    },
  },
  400: {
    ...memberIdError,
    ...invalid('limit', 'limit must not be greater than 50'),
    ...failure(
      'FOLLOW_CURSOR_INVALID',
      '팔로우 목록 커서가 올바르지 않습니다.',
    ),
  },
  401: userAuth,
  404: profileMissing,
  503: profileDependencies,
};
const summaryPost = {
  id: 'bb101ed0-0c36-4ae3-8516-e03291876849',
  createdAt: '2026-12-18T03:30:00.000Z',
  author: { id: userId, nickname: '민지', profileImageUrl: photo },
  coverMedia: {
    id: '71601acf-690f-4cc0-b5ca-845639309aee',
    mediaType: 'IMAGE',
    width: 1080,
    height: 1440,
    url: 'https://images.example.com/post.jpg',
    durationMs: null,
    thumbnailUrl: null,
  },
  mediaCount: 3,
  likeCount: 1,
  commentCount: 0,
  viewer: { isAuthor: false, hasLiked: true, hasBookmarked: true },
};
function postPageExamples(
  scope: 'topicId' | 'userId' | 'brandId' | 'following' | 'bookmarks',
): Responses {
  const field =
    scope === 'following' || scope === 'bookmarks' ? undefined : scope;
  return {
    200: {
      last: {
        summary: '마지막 페이지',
        value: {
          data:
            scope !== 'bookmarks'
              ? [summaryPost]
              : [
                  {
                    postId: summaryPost.id,
                    bookmarkedAt: '2026-12-18T04:30:00.000Z',
                    status: 'AVAILABLE',
                    post: summaryPost,
                  },
                  {
                    postId: 'ec86f45f-e756-4175-9816-289b9bb11536',
                    bookmarkedAt: '2026-12-17T00:00:00.000Z',
                    status: 'DELETED',
                    post: null,
                  },
                ],
          pagination: { nextCursor: null },
        },
      },
      empty: {
        summary: '게시글 없음',
        value: { data: [], pagination: { nextCursor: null } },
      },
    },
    400: {
      ...(field &&
        invalid(
          field,
          field === 'topicId'
            ? 'topicId must be a UUID'
            : '올바른 UUID가 필요합니다.',
        )),
      ...invalid('limit', 'limit must not be greater than 50'),
      ...failure(
        'POST_LIST_CURSOR_INVALID',
        '게시글 목록 커서가 올바르지 않습니다.',
      ),
    },
    401: userAuth,
    ...(field && {
      404: failure(
        'POST_LIST_TARGET_NOT_FOUND',
        '게시글 목록의 조회 대상을 찾을 수 없습니다.',
      ),
    }),
    503: {
      ...database,
      ...failure('STORAGE_UNAVAILABLE', '미디어 주소를 발급할 수 없습니다.'),
    },
  };
}
const commentExample = {
  id: 'b3c2562e-134c-4538-bffe-959e06f25063',
  content: '03호예요.',
  version: 2,
  editedAt: '2026-12-18T04:00:00.000Z',
};
const commentErrors = {
  400: invalid('commentId', '올바른 UUID가 필요합니다.'),
  401: userAuth,
  403: failure('POST_COMMENT_FORBIDDEN', '본인 댓글만 변경할 수 있습니다.'),
  404: {
    ...failure('POST_NOT_FOUND', '게시글을 찾을 수 없습니다.'),
    ...failure('POST_COMMENT_NOT_FOUND', '댓글을 찾을 수 없습니다.'),
  },
  503: database,
};
const catalogCategory = {
  id: 'a180a1ac-7554-4e0f-ae3a-000000000005',
  name: '립스틱',
};
const catalogOption = {
  id: '94be24ab-3c31-49f7-8749-d0d4b65a4020',
  name: '02 코랄',
  isDefault: false,
  price: 18000,
};
const catalogItem = {
  id: '6e1bded6-e419-4eb2-a0b6-0259adb8ab13',
  name: '글로우 립',
  brand: { id: brand.id, name: brand.name },
  category: catalogCategory,
  productType: 'COSMETIC',
  variantCount: 1,
  soleVariant: catalogOption,
  coverImageUrl: photo,
};
const catalogUnavailable = failure(
  'CATALOG_PRODUCT_NOT_FOUND',
  '선택 가능한 상품을 찾을 수 없습니다.',
);
const catalogStorage = {
  ...database,
  ...failure('STORAGE_UNAVAILABLE', '상품 사진 주소를 발급할 수 없습니다.'),
};
const catalogCursorError = {
  ...invalid('limit', 'limit must not be greater than 50'),
  ...failure('CATALOG_CURSOR_INVALID', '상품 조회 커서가 올바르지 않습니다.'),
};
function catalogPage(item: unknown) {
  return {
    last: {
      summary: '마지막 페이지',
      value: { data: [item], pagination: { nextCursor: null } },
    },
    empty: {
      summary: '조회 결과 없음',
      value: { data: [], pagination: { nextCursor: null } },
    },
  };
}
const adminProductSummary = {
  id: catalogItem.id,
  name: catalogItem.name,
  brandId: brand.id,
  brandName: brand.name,
  categoryId: catalogCategory.id,
  productType: 'COSMETIC',
  status: 'ACTIVE',
  coverImageUrl: photo,
  categoryPath: [
    { id: category.parentId, name: '화장품', isActive: true },
    { ...catalogCategory, isActive: true },
  ],
  variantCount: 1,
  activeVariantCount: 0,
  createdAt: '2026-12-18T00:00:00.000000Z',
  updatedAt: '2026-12-18T00:00:00.000000Z',
};
const adminUserSummary = {
  userId,
  nickname: 'Lip01',
  provider: 'kakao',
  joinedAt: '2026-12-20T12:00:00.123456Z',
};
const operations: Record<string, Responses> = {
  listAdminUsers: {
    ...catalogAuth,
    200: catalogPage(adminUserSummary),
    400: {
      ...invalid('limit', '1~50 사이의 정수를 입력하세요.'),
      ...failure(
        'ADMIN_USER_CURSOR_INVALID',
        '회원 조회 커서가 올바르지 않습니다.',
      ),
    },
  },
  getAdminUser: {
    ...catalogAuth,
    200: success('회원 상세', {
      ...adminUserSummary,
      maskedEmail: 'lip***@example.com',
      profilePhotoCount: 0,
      interests: [],
      preferredBrands: [],
      postCount: 3,
      commentCount: 2,
      followerCount: 7,
      followingCount: 1,
    }),
    400: memberIdError,
    404: failure('USER_NOT_FOUND', '회원을 찾을 수 없습니다.'),
  },

  updateAdminProduct: {
    ...productAuth,
    200: success('상품 저장 완료', {
      id: catalogItem.id,
      version: '5407ac85-d7bc-4d48-bc5e-af9875422ffb',
      updatedAt: adminProductSummary.updatedAt,
    }),
    400: {
      ...invalid('version', '올바른 UUID가 필요합니다.'),
      ...failure('PRODUCT_INVALID', '기존 옵션을 빠짐없이 보내세요.'),
    },
    404: {
      ...failure('PRODUCT_NOT_FOUND', '상품을 찾을 수 없습니다.'),
      ...failure(
        'PRODUCT_CATEGORY_NOT_FOUND',
        '상품 카테고리를 찾을 수 없습니다.',
      ),
      ...failure('BRAND_NOT_FOUND', '브랜드를 찾을 수 없습니다.'),
    },
    409: {
      ...failure(
        'PRODUCT_VERSION_CONFLICT',
        '상품이 변경되었습니다. 최신 상세를 확인하세요.',
      ),
      ...failure(
        'PRODUCT_STATUS_CONFLICT',
        '허용되지 않는 상품 상태 변경입니다.',
      ),
      ...failure(
        'PRODUCT_NOT_PUBLISHABLE',
        '활성 상품에는 사진과 활성 옵션이 필요합니다.',
      ),
      ...failure(
        'PRODUCT_NAME_CONFLICT',
        '동일 브랜드에 같은 상품명이 있습니다.',
      ),
      ...failure(
        'PRODUCT_CATEGORY_UNAVAILABLE',
        '활성 최하위 카테고리만 선택할 수 있습니다.',
      ),
    },
  },
  listAdminProducts: {
    ...productAuth,
    200: catalogPage(adminProductSummary),
    400: catalogCursorError,
  },
  getAdminProduct: {
    ...productAuth,
    200: success('활성 옵션이 없는 상품', {
      ...adminProductSummary,
      version: 'd95be7ed-23ab-4679-8338-813be2f0b945',
      description: null,
      variants: [{ ...catalogOption, sortOrder: 0, isActive: false }],
      images: [
        {
          id: '21d553c1-17cd-4d80-ac4b-bab123d47567',
          sortOrder: 0,
          url: photo,
        },
      ],
      isSelectable: false,
      selectionBlockReasons: ['NO_ACTIVE_VARIANT'],
    }),
    400: invalid('productId', '올바른 UUID가 필요합니다.'),
    404: failure('PRODUCT_NOT_FOUND', '상품을 찾을 수 없습니다.'),
  },

  listCatalogProducts: {
    200: catalogPage(catalogItem),
    400: {
      ...catalogCursorError,
      ...failure(
        'CATALOG_FILTER_MISMATCH',
        '상품 종류와 분류가 일치하지 않습니다.',
      ),
    },
    401: userAuth,
    404: {
      ...failure('CATALOG_BRAND_NOT_FOUND', '브랜드를 찾을 수 없습니다.'),
      ...failure('CATALOG_CATEGORY_NOT_FOUND', '분류를 찾을 수 없습니다.'),
    },
    503: catalogStorage,
  },
  getCatalogProduct: {
    200: success('상품 상세', {
      ...catalogItem,
      description: null,
      categoryPath: [catalogCategory],
      images: [{ id: '21d553c1-17cd-4d80-ac4b-bab123d47567', url: photo }],
    }),
    400: invalid('productId', '올바른 UUID가 필요합니다.'),
    401: userAuth,
    404: catalogUnavailable,
    503: catalogStorage,
  },
  listCatalogProductVariants: {
    200: catalogPage(catalogOption),
    400: catalogCursorError,
    401: userAuth,
    404: catalogUnavailable,
    503: database,
  },
  listCatalogProductCategories: {
    200: success('회원 분류 목록', [
      {
        ...catalogCategory,
        parentId: null,
        depth: 1,
        isLeaf: true,
        productType: 'COSMETIC',
      },
    ]),
    400: invalid(
      'productType',
      'productType must be one of the following values: COSMETIC, DEVICE',
    ),
    401: userAuth,
    503: database,
  },
  listPostComments: {
    200: {
      last: {
        summary: '댓글 마지막 페이지',
        value: {
          data: [
            {
              ...commentExample,
              createdAt: summaryPost.createdAt,
              author: { ...summaryPost.author, isPostAuthor: true },
              viewer: { isAuthor: false },
            },
          ],
          pagination: { nextCursor: null },
        },
      },
      empty: {
        summary: '댓글 없음',
        value: { data: [], pagination: { nextCursor: null } },
      },
    },
    400: {
      ...invalid('limit', 'limit must not be greater than 50'),
      ...failure(
        'POST_COMMENT_CURSOR_INVALID',
        '댓글 목록 커서가 올바르지 않습니다.',
      ),
    },
    401: userAuth,
    404: failure('POST_NOT_FOUND', '게시글을 찾을 수 없습니다.'),
    503: {
      ...database,
      ...failure('STORAGE_UNAVAILABLE', '미디어 주소를 발급할 수 없습니다.'),
    },
  },
  updatePostComment: {
    ...commentErrors,
    200: success('수정 완료', commentExample),
    400: {
      ...invalid(
        'expectedVersion',
        'expectedVersion must be an integer number',
      ),
      ...failure(
        'POST_COMMENT_INVALID_CONTENT',
        '댓글은 공백을 제외한 내용이 있어야 하며 200자 이하여야 합니다.',
      ),
    },
    409: failure(
      'POST_COMMENT_VERSION_CONFLICT',
      '댓글이 변경되었습니다. 다시 조회하세요.',
    ),
  },
  deletePostComment: commentErrors,
  loginAdmin: {
    ...adminDetail,
    400: failure('ADMIN_INVALID', '아이디를 확인하세요.'),
    401: failure('ADMIN_LOGIN_FAILED', '아이디 또는 비밀번호를 확인하세요.'),
  },
  getCurrentAdmin: adminDetail,
  changeAdminPassword: {
    400: failure(
      'ADMIN_PASSWORD_INVALID',
      '기존과 다른 안전한 비밀번호를 10~128자로 입력하세요.',
    ),
  },
  getAdmin: { ...adminDetail, ...adminTarget },
  renameAdmin: {
    ...adminDetail,
    ...adminTarget,
    400: { ...invalidId, ...adminName },
  },
  unlockAdmin: { ...adminDetail, ...stateChange },
  enableAdmin: { ...adminDetail, ...stateChange },
  disableAdmin: {
    ...stateChange,
    200: success('정지', { ...admin, status: 'DISABLED' }),
  },
  createAdmin: {
    400: {
      ...adminName,
      ...invalid('loginId', '영문, 숫자, 점, 밑줄, 하이픈으로 입력하세요.'),
    },
    409: failure('ADMIN_DUPLICATE', '이미 사용 중인 아이디입니다.'),
    201: success('관리자 생성', {
      admin: { ...admin, mustChangePassword: true },
      temporaryPassword: '<일회 표시>',
    }),
  },
  resetAdminPassword: {
    ...adminTarget,
    403: otherAdmin,
    200: success('초기화', { temporaryPassword: '<일회 표시>' }),
  },
  listAdmins: { 200: success('관리자 목록', [admin]) },
  getAdminHistory: {
    ...adminTarget,
    400: { ...invalidId, ...invalidLimit },
    200: {
      success: {
        summary: '로그인 실패로 인한 잠금',
        value: {
          data: [
            {
              id: userId,
              actorId: null,
              result: 'LOCK_TRIGGERED',
              createdAt: '2026-01-01T00:00:00Z',
              ipAddress: '192.0.2.1',
              userAgent: 'ExampleBrowser',
            },
          ],
          pagination: { offset: 0, limit: 20, total: 1 },
        },
      },
    },
  },

  updateAdminProductCategory: {
    ...catalogAuth,
    200: success('분류 수정 완료', {
      id: category.id,
      version: 'de247255-8285-4265-9697-64af24c326d9',
    }),
    400: {
      ...invalid('version', '올바른 UUID가 필요합니다.'),
      ...failure('PRODUCT_CATEGORY_INVALID', '수정할 항목을 지정하세요.'),
    },
    404: failure('CATEGORY_NOT_FOUND', '분류를 찾을 수 없습니다.'),
    409: {
      ...categoryConflicts,
      ...failure(
        'CATEGORY_NAME_CONFLICT',
        '같은 상위 분류에 동일한 이름이 있습니다.',
      ),
    },
  },
  deleteAdminProductCategory: {
    ...catalogAuth,
    400: invalid('version', '올바른 UUID가 필요합니다.'),
    404: failure('CATEGORY_NOT_FOUND', '분류를 찾을 수 없습니다.'),
    409: {
      ...categoryConflicts,
      ...failure('CATEGORY_STILL_ACTIVE', '먼저 해당 분류를 비활성화하세요.'),
      ...failure('CATEGORY_HAS_CHILDREN', '하위 분류가 남아 있습니다.'),
      ...failure('CATEGORY_HAS_PRODUCTS', '연결된 상품이 남아 있습니다.'),
    },
  },
  listAdminProductCategories: {
    ...catalogAuth,
    200: success('카테고리 목록', [category]),
  },
  createAdminProductCategory: {
    ...catalogAuth,
    201: success('카테고리 생성', category),
    400: {
      ...invalidName,
      ...failure(
        'PRODUCT_CATEGORY_INVALID',
        '상위 카테고리와 상품 종류가 다릅니다.',
      ),
    },
    404: failure(
      'CATEGORY_PARENT_NOT_FOUND',
      '상위 카테고리를 찾을 수 없습니다.',
    ),
    409: {
      ...failure(
        'CATEGORY_NAME_CONFLICT',
        '같은 상위 분류에 동일한 이름이 있습니다.',
      ),
      ...failure(
        'CATEGORY_PARENT_UNAVAILABLE',
        '비활성, 3단계 또는 상품이 있는 카테고리에는 하위 분류를 추가할 수 없습니다.',
      ),
    },
  },
  issueAdminProductImageUpload: {
    ...productAuth,
    201: success('업로드 URL 발급', {
      objectKey: imageKey,
      uploadUrl: 'https://images.example.com/' + imageKey,
      expiresInSeconds: 300,
    }),
    400: invalid('contentType', '이미지 형식 오류'),
  },
  createAdminProduct: {
    ...productAuth,
    201: success('상품 생성', {
      id: userId,
      brandId: brand.id,
      categoryId: category.id,
      name: '수분 크림',
      description: null,
      variants: [
        {
          id: '44444444-4444-4444-8444-444444444444',
          name: '기본',
          isDefault: true,
          price: 25000,
          sortOrder: 0,
        },
      ],
      images: [
        {
          id: '55555555-5555-4555-8555-555555555555',
          objectKey: imageKey,
          sortOrder: 0,
        },
      ],
    }),
    400: {
      ...invalidName,
      ...failure('PRODUCT_INVALID', '업로드되지 않은 상품 이미지입니다.'),
    },
    404: {
      ...failure('BRAND_NOT_FOUND', '브랜드를 찾을 수 없습니다.'),
      ...failure(
        'PRODUCT_CATEGORY_NOT_FOUND',
        '상품 카테고리를 찾을 수 없습니다.',
      ),
    },
    409: {
      ...failure(
        'PRODUCT_NAME_CONFLICT',
        '동일 브랜드에 같은 상품명이 있습니다.',
      ),
      ...failure(
        'PRODUCT_CATEGORY_UNAVAILABLE',
        '활성 최하위 카테고리만 선택할 수 있습니다.',
      ),
    },
  },
  createAdminBrand: brands.create,
  updateAdminBrand: brands.update,
  deleteAdminBrand: brands.remove,
  createAdminInterest: interests.create,
  updateAdminInterest: interests.update,
  deleteAdminInterest: interests.remove,
  searchBrands: {
    200: {
      first: {
        summary: '첫 페이지 · limit=1',
        value: {
          data: [brand],
          pagination: { nextCursor: encodeBrandCursor(brand, '') },
        },
      },
      last: {
        summary: '검색 결과 없음',
        value: { data: [], pagination: { nextCursor: null } },
      },
    },
    400: {
      ...invalidLimit,
      ...failure(
        'BRAND_CURSOR_INVALID',
        '브랜드 검색 커서가 올바르지 않습니다.',
        { cursor: ['브랜드 검색 커서가 올바르지 않습니다.'] },
      ),
    },
    503: database,
  },
  listInterests: {
    200: {
      first: {
        summary: '첫 페이지 · limit=1',
        value: {
          data: [interest],
          pagination: { offset: 0, limit: 1, total: 10 },
        },
      },
      empty: {
        summary: '마지막 항목 이후',
        value: { data: [], pagination: { offset: 10, limit: 1, total: 10 } },
      },
    },
    400: invalidLimit,
    503: database,
  },
  getMyAccount: {
    200: success('카카오 연결 계정', {
      provider: 'kakao',
      maskedEmail: 'bea***@example.com',
    }),
    401: userAuth,
    404: failure('ACCOUNT_NOT_FOUND', '연결 계정을 찾을 수 없습니다.'),
    503: database,
  },
  getPublicProfile: {
    200: success('회원 공개 프로필', {
      userId,
      nickname: '오늘의립',
      profileImageUrl: photo,
      profileImageUrls: [photo],
      interests: [interest],
      preferredBrands: [brand],
      postCount: 5,
      followerCount: 8,
      followingCount: 3,
      viewer,
    }),
    400: memberIdError,
    401: userAuth,
    404: profileMissing,
    503: profileDependencies,
  },
  listFollowers: followPageExamples,
  listFollowings: followPageExamples,
  getMyProfile: {
    200: success('내 프로필', {
      userId,
      postCount: 5,
      followerCount: 8,
      followingCount: 3,
      nickname: '오늘의립',
      profileImageUrl: photo,
      profileImageUrls: [photo],
      profileImageObjectKeys: [],
      interests: [interest],
      preferredBrands: [brand],
    }),
    400: photoKey,
    401: userAuth,
    404: profileMissing,
    503: profileDependencies,
  },
  replaceMyProfile: {
    400: {
      ...invalid('interestIds', 'interestIds must contain at least 1 elements'),
      ...failure(
        'PROFILE_INVALID',
        '사진 키 목록 또는 기존 사진 URL 입력 중 한 가지만 보내세요.',
      ),
      ...photoKey,
    },
    401: userAuth,
    404: profileMissing,
    409: failure('PROFILE_NICKNAME_TAKEN', '이미 사용 중인 별명입니다.', {
      nickname: ['이미 사용 중인 별명입니다.'],
    }),
    503: profileDependencies,
  },
  listMyInterests: {
    200: success('선택한 관심사', [interest]),
    401: userAuth,
    503: { ...database },
  },
  createPostComment: {
    201: success('댓글 작성 완료', {
      id: 'b3c2562e-134c-4538-bffe-959e06f25063',
      createdAt: '2026-12-17T03:30:00.000Z',
    }),
    400: {
      ...invalid('content', 'content must be a string'),
      ...failure(
        'POST_COMMENT_INVALID_CONTENT',
        '댓글은 공백을 제외한 내용이 있어야 하며 200자 이하여야 합니다.',
      ),
    },
    401: userAuth,
    404: failure('POST_NOT_FOUND', '게시글을 찾을 수 없습니다.'),
    503: database,
  },
  getNotificationSettings: {
    200: success('초기 설정', settings),
    401: userAuth,
  },
  updateNotificationSettings: {
    200: success('댓글 알림 해제', {
      ...settings,
      version: 2,
      postCommentEnabled: false,
    }),
    400: {
      ...invalid('version', 'version must not be less than 1'),
      ...failure(
        'NOTIFICATION_SETTINGS_INVALID',
        '변경할 수신 설정을 하나 이상 선택하세요.',
      ),
    },
    401: userAuth,
    409: failure(
      'NOTIFICATION_SETTINGS_CONFLICT',
      '최신 수신 설정을 다시 조회하세요.',
    ),
  },
  listNotifications: {
    200: {
      last: {
        summary: '새 팔로워 알림',
        value: {
          data: [
            {
              id: '33333333-3333-4333-8333-333333333333',
              type: 'NEW_FOLLOWER',
              actorUserId: userId,
              actorNickname: '봄빛',
              postId: null,
              commentId: null,
              createdAt: '2026-12-18T03:30:00.000Z',
              readAt: null,
            },
          ],
          pagination: { nextCursor: null },
        },
      },
    },
    400: {
      ...invalidLimit,
      ...failure(
        'NOTIFICATION_CURSOR_INVALID',
        '알림 커서가 올바르지 않습니다.',
      ),
    },
    401: userAuth,
  },
  getUnreadNotificationCount: {
    200: success('미읽음 수', { count: 1 }),
    401: userAuth,
  },
  markNotificationRead: {
    400: invalid('notificationId', '올바른 UUID가 필요합니다.'),
    401: userAuth,
    404: failure('NOTIFICATION_NOT_FOUND', '알림을 찾을 수 없습니다.'),
  },
  followUser: {
    ...followErrors,
    404: failure('FOLLOW_TARGET_NOT_FOUND', '대상 회원을 찾을 수 없습니다.'),
  },
  unfollowUser: followErrors,
  deletePost: {
    400: invalid('postId', '올바른 UUID가 필요합니다.'),
    401: userAuth,
    403: failure('POST_FORBIDDEN', '본인 게시글만 삭제할 수 있습니다.'),
    404: failure('POST_NOT_FOUND', '게시글을 찾을 수 없습니다.'),
    503: database,
  },
  bookmarkPost: {
    400: invalid('postId', '올바른 UUID가 필요합니다.'),
    401: userAuth,
    404: failure('POST_NOT_FOUND', '게시글을 찾을 수 없습니다.'),
    503: database,
  },
  unbookmarkPost: {
    400: invalid('postId', '올바른 UUID가 필요합니다.'),
    401: userAuth,
    503: database,
  },
  unlikePost: {
    400: invalid('postId', '올바른 UUID가 필요합니다.'),
    401: userAuth,
    503: database,
  },
  likePost: {
    400: invalid('postId', '올바른 UUID가 필요합니다.'),
    401: userAuth,
    404: failure('POST_NOT_FOUND', '게시글을 찾을 수 없습니다.'),
    503: database,
  },
  listPosts: postPageExamples('topicId'),
  listUserPosts: postPageExamples('userId'),
  listBrandPosts: postPageExamples('brandId'),
  listMyBookmarks: postPageExamples('bookmarks'),
  listMyFollowingPosts: postPageExamples('following'),
  getPostDetail: {
    200: success('사진에 상품이 표시된 게시글', {
      id: 'bb101ed0-0c36-4ae3-8516-e03291876849',
      content: '오늘의 립',
      createdAt: '2026-12-18T03:30:00.000Z',
      author: { id: userId, nickname: '민지', profileImageUrl: photo },
      topics: [{ id: interest.id, name: interest.name }],
      media: [
        {
          id: '71601acf-690f-4cc0-b5ca-845639309aee',
          mediaType: 'IMAGE',
          width: 1080,
          height: 1440,
          url: 'https://images.example.com/post.jpg',
          durationMs: null,
          thumbnailUrl: null,
        },
      ],
      productTags: [
        {
          id: 'b3ccda11-76dc-4da5-b669-f9fa772dcd24',
          brandId: null,
          productVariantId: null,
          brandName: '예시뷰티',
          productName: '틴트',
          variantName: '03',
          placement: {
            postMediaId: '71601acf-690f-4cc0-b5ca-845639309aee',
            x: 0.25,
            y: 0.5,
          },
        },
      ],
      likeCount: 1,
      commentCount: 0,
      viewer: {
        isAuthor: false,
        hasLiked: true,
        hasBookmarked: false,
        isFollowingAuthor: false,
      },
    }),
    400: invalid('postId', '올바른 UUID가 필요합니다.'),
    401: userAuth,
    404: failure('POST_NOT_FOUND', '게시글을 찾을 수 없습니다.'),
    503: {
      ...database,
      ...failure('STORAGE_UNAVAILABLE', '미디어 주소를 발급할 수 없습니다.'),
    },
  },
  createPost: {
    201: success('게시글 작성 완료', {
      id: userId,
      createdAt: '2026-12-16T06:30:00.000Z',
    }),
    400: {
      ...failure(
        'POST_INVALID_TAG_PLACEMENT',
        '첨부한 사진 한 장과 0~1 사이의 소수점 이하 6자리 이내 좌표를 지정하세요.',
      ),
      ...failure('POST_INVALID_TOPIC', '주제를 1개 이상 선택하세요.'),
      ...failure(
        'POST_DUPLICATE_TOPIC',
        '같은 주제를 중복 선택할 수 없습니다.',
      ),
      ...failure(
        'POST_INVALID_CONTENT',
        '본문은 최대 500자까지 작성할 수 있습니다.',
      ),
      ...failure(
        'POST_DUPLICATE_MEDIA',
        '같은 미디어를 중복 첨부할 수 없습니다.',
      ),
      ...failure(
        'POST_INVALID_PRODUCT_TAG',
        '상품 옵션 ID 또는 직접 입력한 상품 정보를 확인하세요.',
      ),
      ...failure(
        'POST_INVALID_PRODUCT_TAG_COUNT',
        '상품은 최대 20개까지 태그할 수 있습니다.',
      ),
      ...failure(
        'POST_INVALID_MEDIA_COUNT',
        '사진과 영상을 합쳐 1~5개까지 첨부할 수 있으며 영상은 최대 1개입니다.',
      ),
      ...failure(
        'POST_DUPLICATE_PRODUCT_TAG',
        '같은 상품 옵션을 중복 태그할 수 없습니다.',
      ),
    },
    401: userAuth,
    404: {
      ...failure('POST_MEDIA_NOT_FOUND', '미디어를 찾을 수 없습니다.'),
      ...failure('POST_TOPIC_NOT_FOUND', '선택한 주제를 찾을 수 없습니다.'),
      ...failure(
        'POST_PRODUCT_VARIANT_NOT_FOUND',
        '선택 가능한 상품 옵션을 찾을 수 없습니다.',
      ),
    },
    409: {
      ...failure('POST_MEDIA_ALREADY_ATTACHED', '이미 첨부한 미디어입니다.'),
      ...failure('POST_MEDIA_EXPIRED', '미디어가 만료됐습니다.'),
      ...failure('POST_MEDIA_NOT_READY', '첨부할 수 없는 미디어입니다.'),
    },
    503: database,
  },
  issuePostMediaUpload: {
    200: success('게시글 미디어 업로드 URL', {
      uploadId: userId,
      objectKey: 'post/temp/' + userId + '/' + userId + '.mp4',
      uploadUrl: 'https://storage.example.com/post/temp/example.mp4',
      expiresInSeconds: 300,
    }),
    400: failure('POST_MEDIA_INVALID', '지원하지 않는 미디어 형식입니다.'),
    401: userAuth,
    503: {
      ...database,
      ...failure('POST_MEDIA_UNAVAILABLE', '잠시 후 다시 시도하세요.'),
    },
  },
  completePostMediaUpload: {
    200: success('검증된 영상', {
      uploadId: userId,
      mediaType: 'VIDEO',
      status: 'READY',
      fileSize: 120000,
      width: 1080,
      height: 1920,
      durationMs: 8500,
    }),
    400: failure('POST_MEDIA_INVALID', '영상은 10초 이하여야 합니다.'),
    401: userAuth,
    404: failure('POST_MEDIA_NOT_FOUND', '업로드를 찾을 수 없습니다.'),
    409: failure('POST_MEDIA_CONFLICT', '파일 업로드를 먼저 완료하세요.'),
    503: {
      ...database,
      ...failure('POST_MEDIA_UNAVAILABLE', '잠시 후 다시 시도하세요.'),
    },
  },
  issueStorageUploadUrl: {
    200: success('사진 업로드 URL 발급 · 예시 URL', {
      objectKey,
      uploadUrl:
        'https://storage.example.com/' +
        objectKey +
        '?X-Amz-Expires=300&X-Amz-Signature=example',
      expiresInSeconds: 300,
    }),
    400: {
      ...invalid('contentLength', 'contentLength must not be less than 1'),
      ...failure(
        'PROFILE_UPLOAD_INVALID',
        '프로필 이미지 형식 또는 크기가 올바르지 않습니다.',
      ),
    },
    401: userAuth,
    503: {
      ...failure('STORAGE_UNAVAILABLE', '업로드 URL을 발급할 수 없습니다.'),
    },
  },
  logout: { 401: userAuth, 503: database },
  socialLogin: {
    200: success('세션 쿠키 발급', {
      userId,
      expiresIn: 3600,
    }),
    400: {
      ...invalid('idToken', 'idToken must be a jwt string'),
      ...failure('SIGNUP_CONSENT_REQUIRED', '최초 가입 동의를 확인하세요.', {
        signupConsent: ['최초 가입 시 동의 정보가 필요합니다.'],
      }),
      ...failure('SOCIAL_LOGIN_INVALID', '로그인 입력을 확인하세요.', {
        appleName: ['제공자와 입력값을 확인하세요.'],
      }),
    },
    401: failure('SOCIAL_CREDENTIAL_INVALID', '소셜 인증에 실패했습니다.'),
    503: {
      ...database,
      ...failure(
        'SOCIAL_LOGIN_UNAVAILABLE',
        '소셜 로그인을 사용할 수 없습니다.',
      ),
    },
  },
};

export function responseExamples(
  operationId: string,
  status: string,
  csrf: boolean,
  setupRequired: boolean,
): Examples | undefined {
  if (status === '429')
    return failure('ADMIN_RATE_LIMIT', '잠시 후 다시 시도하세요.');
  if (status === '401' && !operations[operationId]?.[status])
    return failure('ADMIN_UNAUTHORIZED', '관리자 인증이 필요합니다.');
  if (status === '503') return operations[operationId]?.[status] ?? database;
  if (status === '403')
    return {
      ...(csrf && failure('CSRF_REJECTED', 'CSRF 방어 헤더가 필요합니다.')),
      ...(setupRequired &&
        failure(
          'ADMIN_PASSWORD_CHANGE_REQUIRED',
          '먼저 비밀번호를 변경하세요.',
        )),
      ...operations[operationId]?.[status],
    };
  return status === '500' ? internal : operations[operationId]?.[status];
}

// 계정 관리 컨트롤러의 AdminFilter가 변환하는 추가 오류만 등록한다.
export function adminErrorStatuses(operationId: string) {
  return Object.keys(operations[operationId] ?? {}).filter(
    (status) => Number(status) >= 400,
  );
}
