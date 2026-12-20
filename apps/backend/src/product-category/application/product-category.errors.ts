export class CategoryParentMissing extends Error {}
export class CategoryParentUnavailable extends Error {}
export class CategoryNameConflict extends Error {}

export class CategoryMissing extends Error {}
const categoryConflicts = {
  CATEGORY_VERSION_CONFLICT: '분류가 변경되었습니다. 목록을 다시 확인하세요.',
  CATEGORY_PATH_INVALID: '분류 경로가 올바르지 않습니다.',
  CATEGORY_STILL_ACTIVE: '먼저 해당 분류를 비활성화하세요.',
  CATEGORY_HAS_CHILDREN: '하위 분류가 남아 있습니다.',
  CATEGORY_HAS_PRODUCTS: '연결된 상품이 남아 있습니다.',
};
export class CategoryConflict extends Error {
  constructor(readonly code: keyof typeof categoryConflicts) {
    super(categoryConflicts[code]);
  }
}
