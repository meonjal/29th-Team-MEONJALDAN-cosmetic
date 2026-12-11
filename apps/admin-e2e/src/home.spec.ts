import { expect, test } from '@playwright/test';

test('홈에서 서비스 이름을 보여 준다', async ({ page }) => {
  await page.goto('/');

  await expect(
    page.getByRole('heading', { name: 'Cosmetic Admin' }),
  ).toBeVisible();
});
