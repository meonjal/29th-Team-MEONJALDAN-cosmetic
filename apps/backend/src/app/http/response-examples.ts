import { encodeBrandCursor } from '../../brand/presentation/brand-cursor';
import type { ApiErrorDetail } from './error-response';

type Examples = Record<string, { summary: string; value: unknown }>;
type Responses = Record<string, Examples>;

function success(summary: string, data: unknown): Examples {
  return { success: { summary, value: { data } } };
}
function failure(
  code: string,
  message: string,
  fields?: ApiErrorDetail['fields'],
): Examples {
  const error: ApiErrorDetail = { code, message, ...(fields && { fields }) };
  return { [code]: { summary: code + ' · ' + message, value: { error } } };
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
          : '사용자가 선택한 ' + noun + '는 삭제할 수 없습니다.',
      ),
    },
  };
}

const brands = adminExamples('BRAND', '브랜드', brand);
const interests = adminExamples('INTEREST', '관심사', interest);
const category = {
  id: 'a180a1ac-7554-4e0f-ae3a-000000000005',
  parentId: 'a180a1ac-7554-4e0f-ae3a-000000000001',
  name: '크림',
  productType: 'COSMETIC',
  depth: 2,
  isActive: true,
  isLeaf: true,
  sortOrder: 40,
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
const adminDetail = { 200: success('관리자 정보', admin) };
const operations: Record<string, Responses> = {
  loginAdmin: {
    ...adminDetail,
    401: failure('ADMIN_LOGIN_FAILED', '아이디 또는 비밀번호를 확인하세요.'),
  },
  getCurrentAdmin: adminDetail,
  getAdmin: adminDetail,
  renameAdmin: adminDetail,
  unlockAdmin: adminDetail,
  enableAdmin: adminDetail,
  disableAdmin: { 200: success('정지', { ...admin, status: 'DISABLED' }) },
  createAdmin: {
    201: success('관리자 생성', {
      admin: { ...admin, mustChangePassword: true },
      temporaryPassword: '<일회 표시>',
    }),
  },
  resetAdminPassword: {
    200: success('초기화', { temporaryPassword: '<일회 표시>' }),
  },
  listAdmins: { 200: success('관리자 목록', [admin]) },
  getAdminHistory: {
    200: {
      success: {
        summary: '이력',
        value: { data: [], pagination: { offset: 0, limit: 20, total: 0 } },
      },
    },
  },

  getReadiness: {
    200: { success: { summary: 'DB 연결 정상', value: { status: 'ok' } } },
    503: database,
  },
  getDeploymentStatus: {
    200: {
      success: {
        summary: '배포 확인',
        value: { status: 'ok', revision: 'local' },
      },
    },
    503: database,
  },
  getHealth: { 200: success('서버 정상', { status: 'ok' }) },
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
  getMyProfile: {
    200: success('내 프로필', {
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
  createPost: {
    201: success('게시글 작성 완료', {
      id: userId,
      createdAt: '2026-12-16T06:30:00.000Z',
    }),
    400: {
      ...failure('POST_INVALID_MEDIA_COUNT', '미디어는 1~10개가 필요합니다.'),
      ...failure(
        'POST_DUPLICATE_PRODUCT_TAG',
        '같은 상품 옵션을 중복 태그할 수 없습니다.',
      ),
    },
    401: userAuth,
    404: {
      ...failure('POST_MEDIA_NOT_FOUND', '미디어를 찾을 수 없습니다.'),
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
): Examples | undefined {
  if (status === '429')
    return failure('ADMIN_RATE_LIMIT', '잠시 후 다시 시도하세요.');
  if (status === '401' && !operations[operationId]?.[status])
    return failure('ADMIN_UNAUTHORIZED', '관리자 인증이 필요합니다.');
  if (status === '403')
    return failure('CSRF_REJECTED', 'CSRF 방어 헤더가 필요합니다.');
  return status === '500' ? internal : operations[operationId]?.[status];
}
