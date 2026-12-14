// DESIGN005 の画面のスクリーンショット（入口、骨組み、中のページ）。ふだんの npm test では撮らない。
// 撮る：LD_SHOTS_DIR=<内部の置き場の docs/screens> npx playwright test --project=live e2e/shots-fifth.live.spec.ts
// 名前は design005-<画面>-<言語>-<幅>[-top].png。-top は最初の画面、なしは全体。

import { expect, test, type Page } from '@playwright/test';
import { SOON_PEOPLE } from '../scripts/soon-fixture.mjs';
import { LANGS, SHOTS_DIR, SIZES, shoot } from './design-shots';
import { keepLocal, loginAs, signInAs } from './soon-helpers';
import { Visitor, ownOrigin } from './visitor';

const TASK = 'design005';
const snap = (page: Page, name: string, full: boolean) => shoot(page, name, full, TASK);

test.describe('DESIGN005 の絵（live）', () => {
  test.skip(!SHOTS_DIR, 'LD_SHOTS_DIR があるときだけ撮る');
  test.use({ deviceScaleFactor: 1 });
  test.beforeEach(async ({ page }) => {
    await keepLocal(page);
  });

  let read = '';

  // 見本：会員が3つ頼み、運営が1つを「読みました」にする。棚に1つ置く。その先の進み具合と、運営の返事は、絵にも出さない
  test.beforeAll(async () => {
    const member = new Visitor();
    await loginAs(member, SOON_PEOPLE.member.login);
    const own = async () => ((await (await member.fetch('/api/account/wants')).json()) as { wants: { id: string }[] }).wants;
    for (const { id } of await own()) expect((await member.fetch(`/api/account/wants/${id}`, { method: 'DELETE', headers: { Origin: ownOrigin() } })).status).toBe(204);
    expect((await member.post('/api/want', { want: '机の端に付く、小さな明かり。手を近づけると点く。', lang: 'ja' })).status).toBe(201);
    expect((await member.post('/api/want', { want: '植木の土が乾いたら、光って知らせる札。', lang: 'ja' })).status).toBe(201);
    expect((await member.post('/api/want', { want: 'キーが4つの、左手用のキーボード。', why: '絵を描くときに、よく使う操作を左手に置きたいから。', now_doing: 'substitute', price_yen: 8000, lang: 'ja' })).status).toBe(201);
    const wants = await own();
    expect(wants).toHaveLength(3);
    read = wants[0].id;
    const operator = new Visitor();
    await loginAs(operator, SOON_PEOPLE.operator.login);
    expect((await operator.post(`/api/review/wants/${read}/status`, { status: 'read' })).status).toBe(200);
    expect((await operator.post('/api/review/products', { id: 'shots-shelf', name: '試しの棚', tagline: '画面を確かめるための物です。', body: 'この商品は、画面を確かめるために置いています。', status: 'listed', sort: 1 })).status).toBe(200);
  });

  for (const { lang, prefix } of LANGS) {
    for (const { width, height } of SIZES) {
      test(`入口、ログイン：${lang} 幅${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await page.goto(`${prefix}/`);
        await snap(page, `lp-${lang}-${width}-top`, false);
        await snap(page, `lp-${lang}-${width}`, true);
        await page.goto(`${prefix}/login`);
        await snap(page, `login-${lang}-${width}-top`, false);
      });

      test(`ハブ、頼んだ物、1件、作る、アカウント：${lang} 幅${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await signInAs(page, SOON_PEOPLE.member.login);
        await page.goto(`${prefix}/home`, { waitUntil: 'networkidle' });
        await expect(page.locator(width >= 1024 ? '[data-event]' : '[data-want-item]').first()).toBeVisible();
        await snap(page, `hub-${lang}-${width}-top`, false);
        await snap(page, `hub-${lang}-${width}`, true);
        await page.goto(`${prefix}/requests`, { waitUntil: 'networkidle' });
        await expect(page.locator(width >= 1024 ? '[data-requests-pane] [data-request-steps]' : '[data-want-item]').first()).toBeVisible();
        await snap(page, `requests-${lang}-${width}-top`, false);
        await page.goto(`${prefix}/requests/${read}`, { waitUntil: 'networkidle' });
        await expect(page.locator('[data-request-steps] [aria-current="step"]')).toBeVisible();
        await snap(page, `request-${lang}-${width}-top`, false);
        await snap(page, `request-${lang}-${width}`, true);
        await page.goto(`${prefix}/make`, { waitUntil: 'networkidle' });
        await snap(page, `make-${lang}-${width}-top`, false);
        await page.goto(`${prefix}/account`, { waitUntil: 'networkidle' });
        await snap(page, `account-${lang}-${width}-top`, false);
      });

      test(`作られた物、1件、商品：${lang} 幅${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await signInAs(page, SOON_PEOPLE.member.login);
        await page.goto(`${prefix}/made`, { waitUntil: 'networkidle' });
        await snap(page, `made-${lang}-${width}-top`, false);
        await snap(page, `made-${lang}-${width}`, true);
        await page.goto(`${prefix}/made/keypad-4`, { waitUntil: 'networkidle' });
        await expect(page.locator('[data-shape="ready"]')).toBeVisible({ timeout: 30_000 });
        await page.waitForTimeout(1200);
        await snap(page, `made-keypad-4-${lang}-${width}-top`, false);
        await page.goto(`${prefix}/products`, { waitUntil: 'networkidle' });
        await snap(page, `products-${lang}-${width}-top`, false);
        await page.goto(`${prefix}/products/shots-shelf`, { waitUntil: 'networkidle' });
        await snap(page, `product-${lang}-${width}-top`, false);
      });
    }
  }

  for (const { width, height } of SIZES) {
    test(`ハブ、まだ何も頼んでいない人：ja 幅${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await signInAs(page, SOON_PEOPLE.operator.login);
      await page.goto('/home', { waitUntil: 'networkidle' });
      await expect(page.locator('[data-wants-empty]')).toBeVisible();
      await snap(page, `hub-empty-ja-${width}-top`, false);
    });
  }
});
