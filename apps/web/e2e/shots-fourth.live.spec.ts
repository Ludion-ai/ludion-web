// DESIGN004 の画面のスクリーンショット（中のページの「作業の形」と、作られた物の1件の中身）。ふだんの npm test では撮らない。
// 撮る：LD_SHOTS_DIR=<内部の置き場の docs/screens> npx playwright test --project=live e2e/shots-fourth.live.spec.ts
// 名前は design004-<画面>-<言語>-<幅>[-top].png。

import { expect, firefox, test, webkit, type Page } from '@playwright/test';
import { join } from 'node:path';
import { SOON_PEOPLE } from '../scripts/soon-fixture.mjs';
import { LANGS, SHOTS_DIR, SIZES, shoot } from './design-shots';
import { keepLocal, loginAs, signInAs } from './soon-helpers';
import { Visitor, ownOrigin } from './visitor';

const TASK = 'design004';
const snap = (page: Page, name: string, full: boolean) => shoot(page, name, full, TASK);

/** 立体の形が描けて、最初の回りこみが止まるまで待つ。 */
export async function shapeReady(page: Page) {
  await expect(page.locator('[data-shape="ready"]')).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(1200);
}

test.describe('DESIGN004 の絵（live）', () => {
  test.skip(!SHOTS_DIR, 'LD_SHOTS_DIR があるときだけ撮る');
  test.use({ deviceScaleFactor: 1 });
  test.beforeEach(async ({ page }) => {
    await keepLocal(page);
  });

  let read = '';

  // 見本：会員が3つ頼み、運営が1つを「読みました」にする。その先の進み具合と、運営の返事は、絵にも出さない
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
  });

  for (const { lang, prefix } of LANGS) {
    for (const { width, height } of SIZES) {
      test(`ハブ、頼んだ物、1件：${lang} 幅${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await signInAs(page, SOON_PEOPLE.member.login);
        await page.goto(`${prefix}/home`);
        await expect(page.locator('[data-want-item]').first()).toBeVisible();
        await expect(page.locator('[data-event]')).toHaveCount(4);
        await snap(page, `hub-${lang}-${width}-top`, false);
        await snap(page, `hub-${lang}-${width}`, true);
        await page.goto(`${prefix}/requests`);
        await expect(page.locator('[data-want-item]')).toHaveCount(3);
        await snap(page, `requests-${lang}-${width}-top`, false);
        await page.goto(`${prefix}/requests/${read}`);
        await expect(page.locator('[data-request-steps] [aria-current="step"]')).toBeVisible();
        await page.waitForLoadState('networkidle');
        await snap(page, `request-${lang}-${width}-top`, false);
        await snap(page, `request-${lang}-${width}`, true);
      });

      test(`作られた物、1件：${lang} 幅${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await signInAs(page, SOON_PEOPLE.member.login);
        await page.goto(`${prefix}/made`);
        await expect(page.locator('[data-made-card]')).toHaveCount(4);
        await snap(page, `made-${lang}-${width}-top`, false);
        await snap(page, `made-${lang}-${width}`, true);
        // 形：組んだ形
        await page.goto(`${prefix}/made/keypad-4`);
        await shapeReady(page);
        await snap(page, `made-keypad-4-shape-${lang}-${width}-top`, false);
        // 形：部品を選ぶと、開いて、印が付く
        await page.locator('[data-part-group^="capacitor"]').first().click();
        await expect(page.locator('canvas')).toHaveAttribute('data-open', '1.00');
        await page.waitForTimeout(300);
        // 選んだ行と、印の付いた形が、1つの画面に入る（モバイルでは、形が上に残る）
        await snap(page, `made-keypad-4-shape-open-${lang}-${width}-top`, false);
        await page.evaluate(() => window.scrollTo(0, 0));
        // 基板の図（選んだ部品の印が付いたまま）
        await page.locator('#made-tab-board').click();
        await expect(page.locator('[data-board]')).toBeVisible();
        await snap(page, `made-keypad-4-board-${lang}-${width}-top`, false);
        // 絵
        await page.locator('#made-tab-pictures').click();
        await expect(page.locator('[data-made-views]')).toBeVisible();
        await snap(page, `made-keypad-4-pictures-${lang}-${width}-top`, false);
      });
    }
  }

  test('ほかの物：ja 幅1440', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, SOON_PEOPLE.member.login);
    for (const slug of ['keypad-knob', 'lamp', 'light-3']) {
      await page.goto(`/made/${slug}`);
      await shapeReady(page);
      await snap(page, `made-${slug}-shape-ja-1440-top`, false);
      await page.locator('[data-shape-open]').fill('100');
      await expect(page.locator('canvas')).toHaveAttribute('data-open', '1.00');
      await page.waitForTimeout(300);
      await snap(page, `made-${slug}-shape-open-ja-1440-top`, false);
      await page.locator('#made-tab-board').click();
      await expect(page.locator('[data-board]')).toBeVisible();
      await snap(page, `made-${slug}-board-ja-1440-top`, false);
    }
  });

  // まだ何も頼んでいない人のハブ（運営は、ここでは何も頼んでいない）
  for (const { width, height } of [SIZES[0], SIZES[2]]) {
    test(`ハブ、0件：ja 幅${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await signInAs(page, SOON_PEOPLE.operator.login);
      await page.goto('/home');
      await expect(page.locator('[data-wants-empty]')).toBeVisible();
      await expect(page.locator('[data-feed-empty]')).toBeVisible();
      await snap(page, `hub-empty-ja-${width}-top`, false);
      await snap(page, `hub-empty-ja-${width}`, true);
    });
  }

  // ほかのエンジン（Firefox、WebKit）での見え方
  for (const [name, engine] of [
    ['firefox', firefox],
    ['webkit', webkit],
  ] as const) {
    for (const { width, height } of [SIZES[0], SIZES[2]]) {
      test(`${name}：ハブ、作られた物の1件（ja 幅${width}）`, async ({ baseURL }) => {
        const browser = await engine.launch();
        const context = await browser.newContext({ baseURL, viewport: { width, height }, deviceScaleFactor: 1, locale: 'ja-JP' });
        const page = await context.newPage();
        await keepLocal(page);
        await signInAs(page, SOON_PEOPLE.member.login);
        await page.goto('/home');
        await expect(page.locator('[data-want-item]').first()).toBeVisible();
        await page.waitForLoadState('networkidle');
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({ path: join(SHOTS_DIR!, `${TASK}-hub-ja-${width}-top-${name}.png`) });
        await page.goto('/made/keypad-4');
        // 形を描けるエンジンなら形、描けなければ設計の絵（どちらでも、読みこみ中のままにはならない）
        await expect(page.locator('[data-shape="ready"], [data-shape="failed"]')).toBeVisible({ timeout: 30_000 });
        await page.waitForTimeout(1200);
        await page.screenshot({ path: join(SHOTS_DIR!, `${TASK}-made-keypad-4-shape-ja-${width}-top-${name}.png`) });
        await browser.close();
      });
    }
  }

  // 1件だけ頼んだ人のハブ（上の絵を撮り終えてから、2つを取り消す）
  test('ハブ、1件：ja 幅390 と 1440', async ({ page }) => {
    const member = new Visitor();
    await loginAs(member, SOON_PEOPLE.member.login);
    const { wants } = (await (await member.fetch('/api/account/wants')).json()) as { wants: { id: string }[] };
    for (const { id } of wants.filter((want) => want.id !== read)) expect((await member.fetch(`/api/account/wants/${id}`, { method: 'DELETE', headers: { Origin: ownOrigin() } })).status).toBe(204);
    await signInAs(page, SOON_PEOPLE.member.login);
    for (const { width, height } of [SIZES[0], SIZES[2]]) {
      await page.setViewportSize({ width, height });
      await page.goto('/home');
      await expect(page.locator('[data-want-item]')).toHaveCount(1);
      await snap(page, `hub-one-ja-${width}-top`, false);
    }
  });
});
