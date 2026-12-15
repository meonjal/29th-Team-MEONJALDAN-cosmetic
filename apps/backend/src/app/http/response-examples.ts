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
const sample = { id: '11111111-1111-4111-8111-111111111111', name: '토너' };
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
      ...failure('ADMIN_AUTH_UNAVAILABLE', '관리자 인증 설정이 필요합니다.'),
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
        '사용자가 선택한 ' + noun + '는 삭제할 수 없습니다.',
      ),
    },
  };
}

const brands = adminExamples('BRAND', '브랜드', brand);
const interests = adminExamples('INTEREST', '관심사', interest);
const operations: Record<string, Responses> = {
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
  registerSample: {
    201: success('샘플 등록', { id: sample.id }),
    400: {
      ...invalidName,
      ...failure('SAMPLE_INVALID', '샘플 이름은 1~100자로 입력하세요.', {
        name: ['샘플 이름은 1~100자로 입력하세요.'],
      }),
    },
    503: database,
  },
  getSample: {
    200: success('샘플 조회', sample),
    400: invalidId,
    404: failure('SAMPLE_NOT_FOUND', '샘플을 찾을 수 없습니다.'),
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
    503: profileDependencies,
  },
  listMyInterests: {
    200: success('선택한 관심사', [interest]),
    401: userAuth,
    503: { ...database },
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
  if (status === '403')
    return failure('CSRF_REJECTED', 'CSRF 방어 헤더가 필요합니다.');
  return status === '500' ? internal : operations[operationId]?.[status];
}
