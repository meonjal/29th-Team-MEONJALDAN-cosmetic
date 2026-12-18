import { CatalogCategoryService } from './catalog-category.service';
it('형제 표시 순서를 유지하며 부모, 자식, 손자 순서로 조회한다', async () => {
  const root = {
    id: '1',
    parentId: null,
    depth: 1,
    name: '기기',
    productType: 'DEVICE' as const,
    isLeaf: false,
  };
  const child = { ...root, id: '2', parentId: '1', depth: 2 };
  const leaf = { ...child, id: '3', parentId: '2', depth: 3, isLeaf: true };
  const other = { ...child, id: '4', isLeaf: true };
  const service = new CatalogCategoryService({
    find: async () => [leaf, child, root, other],
  });
  expect(await service.list()).toEqual([root, child, leaf, other]);
});
