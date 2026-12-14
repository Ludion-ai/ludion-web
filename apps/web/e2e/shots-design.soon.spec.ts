// DESIGN002 の画面のスクリーンショット（準備中のページ）。ふだんの npm test では撮らない。
// 撮る：LD_SHOTS_DIR=<内部の置き場の docs/screens> npx playwright test --project=live --project=soon e2e/shots-design

import { expect, test } from '@playwright/test';
import { LANGS, SHOTS_DIR, SIZES, shoot } from './design-shots';
import { keepLocal } from './soon-helpers';

test.describe('DESIGN002 の絵（soon：準備中のページ）', () => {
  test.skip(!SHOTS_DIR, 'LD_SHOTS_DIR があるときだけ撮る');
  test.use({ deviceScaleFactor: 1 });
  test.beforeEach(async ({ page }) => {
    await keepLocal(page);
  });

  for (const { lang, prefix } of LANGS) {
    for (const { width, height } of SIZES) {
      test(`準備中のページ：${lang} 幅${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await page.goto(`${prefix}/`);
        await expect(page.locator('[data-want]')).toBeVisible();
        await shoot(page, `soon-${lang}-${width}-top`, false);
        await shoot(page, `soon-${lang}-${width}`, true);
      });
    }
  }
});
