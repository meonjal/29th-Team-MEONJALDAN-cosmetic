// 실제 호출 시에는 조회·업로드로 받은 ID와 키를 사용한다. 인증 정보는 예시 전용이다.
const brandId = '4d40a9fa-8833-4f30-ba31-000000000001';
const categoryId = 'a180a1ac-7554-4e0f-ae3a-000000000005';
const productVariantId = '44444444-4444-4444-8444-444444444444';
const mediaUploadIds = ['22222222-2222-4222-8222-222222222222'];
const topicIds = ['8344d1e2-4716-4ee1-a371-000000000001'];
const profile = {
  nickname: '오늘의립',
  interestIds: ['8344d1e2-4716-4ee1-a371-000000000001'],
};
const product = {
  brandId,
  categoryId,
  name: '수분 크림',
  images: [{ objectKey: 'products/33333333-3333-4333-8333-333333333333.webp' }],
};
const custom = {
  brandName: '예시 브랜드',
  productName: '수분 크림',
  variantName: '50ml',
};
const photo = { contentType: 'image/jpeg', contentLength: 102400 };
const example = (summary: string, value: object) => ({ summary, value });

export const requestExamples: Record<
  string,
  Record<string, { summary: string; value: object }>
> = {
  updateAdminProduct: {
    hide: example('상품 비활성화', {
      version: 'd95be7ed-23ab-4679-8338-813be2f0b945',
      status: 'INACTIVE',
    }),
    edit: example('옵션 가격과 상품명 변경', {
      version: 'd95be7ed-23ab-4679-8338-813be2f0b945',
      name: '수분 크림',
      variants: [
        {
          id: productVariantId,
          name: '기본',
          isDefault: true,
          isActive: true,
          price: 0,
        },
      ],
    }),
  },
  updateNotificationSettings: {
    comment: example('댓글 알림 끄기', {
      version: 1,
      postCommentEnabled: false,
    }),
  },
  loginAdmin: {
    login: example('관리자 로그인 예시', {
      loginId: 'operator',
      password: '<현재 비밀번호>',
    }),
  },
  changeAdminPassword: {
    change: example('임시 또는 기존 비밀번호 변경', {
      currentPassword: '<현재 비밀번호>',
      newPassword: '<새 비밀번호로 교체하세요>',
    }),
  },
  createAdmin: {
    create: example('운영자 추가', {
      name: '운영 담당자',
      loginId: 'operator.02',
    }),
  },
  renameAdmin: { rename: example('표시 이름 변경', { name: '상품 담당자' }) },
  createAdminInterest: {
    create: example('관심사와 표시 순서 등록', { name: '립', sortOrder: 10 }),
  },
  updateAdminInterest: {
    order: example('순서만 변경', { sortOrder: 20 }),
    rename: example('이름만 변경', { name: '립 메이크업' }),
  },
  createAdminBrand: {
    create: example('브랜드 등록', { name: '피치룸', sortOrder: 10 }),
  },
  updateAdminBrand: {
    order: example('순서만 변경', { sortOrder: 20 }),
    rename: example('이름만 변경', { name: '피치룸 뷰티' }),
  },
  updateAdminProductCategory: {
    edit: example('분류 이름과 표시 순서 변경', {
      version: 'e09cc923-86dc-42e3-8500-75360e1e255c',
      name: '립 메이크업',
      sortOrder: 0,
    }),
    hide: example('하위 설정을 유지한 채 분류 숨김', {
      version: 'e09cc923-86dc-42e3-8500-75360e1e255c',
      isActive: false,
    }),
  },
  createAdminProductCategory: {
    root: example('최상위 분류와 상품 종류 지정', {
      name: '홈케어 기기',
      productType: 'DEVICE',
      sortOrder: 100,
    }),
    child: example('부모의 상품 종류 상속', {
      name: '크림',
      parentId: 'a180a1ac-7554-4e0f-ae3a-000000000001',
      sortOrder: 40,
    }),
  },
  issueAdminProductImageUpload: {
    webp: example('상품 이미지 한 장', {
      contentType: 'image/webp',
      contentLength: 204800,
    }),
  },
  createAdminProduct: {
    basic: example('단일 기본 옵션', {
      ...product,
      variants: [{ price: 25000 }],
    }),
    multiple: example('용량별 옵션과 미정 가격', {
      ...product,
      variants: [
        { name: '50ml', price: 25000 },
        { name: '100ml', price: null },
      ],
    }),
  },
  replaceMyProfile: {
    photo: example('업로드한 사진과 선호 브랜드 설정', {
      ...profile,
      profileImageObjectKeys: [
        'users/22222222-2222-4222-8222-222222222222/profile/33333333-3333-4333-8333-333333333333.jpg',
      ],
      preferredBrandIds: [brandId],
    }),
    urls: example('기존 외부 사진을 유지하고 선호 브랜드 변경 생략', {
      ...profile,
      profileImageUrls: ['https://images.example.com/profile/01.jpg'],
    }),
    clear: example('사진과 선호 브랜드 전체 해제', {
      ...profile,
      profileImageObjectKeys: [],
      preferredBrandIds: [],
    }),
  },
  issueStorageUploadUrl: { photo: example('프로필 사진 한 장', photo) },
  issuePostMediaUpload: {
    photo: example('게시글 사진', photo),
    video: example('게시글 영상', {
      contentType: 'video/mp4',
      contentLength: 120000,
    }),
  },
  updatePostComment: {
    edit: example('본문 수정', { content: '03호예요.', expectedVersion: 1 }),
  },
  createPostComment: {
    text: example('이모지와 줄바꿈이 있는 댓글', {
      content: '발색이 예뻐요! 😊\n지속력은 어떤가요?',
    }),
  },
  createPost: {
    media: example('본문과 태그 생략', { mediaUploadIds, topicIds }),
    registered: example('등록된 상품 옵션 선택', {
      mediaUploadIds,
      topicIds,
      productTags: [{ productVariantId }],
    }),
    custom: example('미등록 상품 직접 입력', {
      mediaUploadIds,
      topicIds,
      productTags: [custom],
    }),
    mixed: example('여러 미디어와 두 가지 상품 태그', {
      content: '오늘 사용한 제품이에요.',
      topicIds,
      mediaUploadIds: [
        ...mediaUploadIds,
        '11111111-1111-4111-8111-111111111111',
      ],
      productTags: [
        {
          productVariantId,
          placement: { mediaUploadId: mediaUploadIds[0], x: 0.25, y: 0.5 },
        },
        custom,
      ],
    }),
  },
};
