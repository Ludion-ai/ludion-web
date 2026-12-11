// SOON001 のスクリーンショット（soon001-*.png）。ふつうのテストでは撮らない。
// LD_SHOTS_DIR=<置く場所> npx playwright test --project=soon e2e/shots-soon.spec.ts

import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { SOON_PEOPLE } from '../scripts/soon-fixture.mjs';
import { keepLocal, loginAs } from './soon-helpers';
import { ownOrigin, Visitor } from './visitor';

const SCREENS = process.env.LD_SHOTS_DIR ?? '';

test.skip(!SCREENS, 'LD_SHOTS_DIR があるときだけ撮る');
// 人が見る絵なので、細かさは2倍
test.use({ deviceScaleFactor: 2 });

test.beforeEach(async ({ page }) => {
  await keepLocal(page);
});

/** 幅の名前。390 は phone、1440 は pc。 */
const deviceOf = (width: number) => (width < 768 ? 'phone' : 'pc');

const shot = async (page: Page, name: string, width: number, fullPage = true) => {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(SCREENS, `soon001-${name}-${deviceOf(width)}${fullPage ? '' : '-top'}.png`), fullPage });
};

/** 運営としてログインする（偽の GitHub）。 */
async function operator() {
  const visitor = new Visitor();
  expect((await loginAs(visitor, SOON_PEOPLE.operator.login)).status).toBe(302);
  return visitor;
}

const SAMPLE = {
  id: 'sample-desk-light',
  name: '見本：机の上の小さな灯り',
  tagline: 'これは画面の見本です。本当の商品ではありません。',
  body: '棚に商品を置くと、このように並びます。\n\n名前、ひとこと、説明、値段の目安を、運営の画面から入れます。',
  price_yen: 4800,
  name_en: 'Sample: a small desk light',
  tagline_en: 'This is a sample for the screen. It is not a real product.',
  body_en: 'When a product is placed on the shelf, it appears like this.\n\nThe name, tagline, description and a rough price are entered from the operator page.',
  sort: 1,
};

for (const [width, height] of [
  [390, 844],
  [1440, 900],
]) {
  test(`準備中のページ 幅${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    // 準備中のページ：soon001-<言語>-<幅>.png（全部）と、-top.png（最初に見える所）
    await page.goto('/');
    await shot(page, 'ja', width);
    await shot(page, 'ja', width, false);
    await page.goto('/en');
    await shot(page, 'en', width);
    await shot(page, 'en', width, false);
    await page.goto('/');
    await page.locator('[data-want]').getByRole('button', { name: 'もう少し教える' }).click();
    await shot(page, 'more-ja', width);
  });

  test(`新しいサイトの中 幅${width}`, async ({ page }) => {
    const visitor = await operator();
    await page.context().addCookies([{ name: 'ld_session', value: visitor.cookies.get('ld_session')!, url: ownOrigin() }]);
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await shot(page, 'landing-ja', width);
    await page.goto('/en');
    await shot(page, 'landing-en', width);
    await page.goto('/make');
    await shot(page, 'make-ja', width);
    await page.goto('/products');
    await shot(page, 'products-empty-ja', width);
    // 見本を棚に置いて撮り、撮ったら棚から下ろす
    expect((await visitor.post('/api/review/products', { ...SAMPLE, status: 'listed' })).status).toBe(200);
    await page.goto('/products');
    await shot(page, 'products-ja', width);
    await page.goto(`/products/${SAMPLE.id}`);
    await shot(page, 'product-ja', width);
    expect((await visitor.post('/api/review/products', { ...SAMPLE, status: 'draft' })).status).toBe(200);
    await page.goto('/admin');
    await shot(page, 'ops-ja', width);
    await page.goto('/admin/products');
    await expect(page.locator('[data-products-admin]')).toBeVisible();
    await shot(page, 'ops-products-ja', width);
  });
}
