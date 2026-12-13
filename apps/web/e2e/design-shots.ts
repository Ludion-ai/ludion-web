// DESIGN001 の画面のスクリーンショットの中身。案 A は soon、案 B は soonb のサーバーで流す。
// 名前は design001-<画面>-<言語>-<幅>[-top].png。-top は最初の画面、なしは全体。

import { chromium, expect, firefox, test, webkit, type Page } from '@playwright/test';
import { join } from 'node:path';
import { keepLocal, signInOperator } from './soon-helpers';

const dir = process.env.LD_SHOTS_DIR;

const SIZES = [
  { width: 390, height: 844 },
  { width: 820, height: 1180 },
  { width: 1440, height: 900 },
] as const;
const LANGS = [
  { lang: 'ja', prefix: '' },
  { lang: 'en', prefix: '/en' },
] as const;

/** 全体を撮る前に、下まで見てから上へ戻る。見えたときに現れる物と、遅れて読む絵を、出しきる。 */
async function settle(page: Page) {
  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += Math.round(window.innerHeight / 2)) {
      window.scrollTo(0, y);
      await new Promise((resolve) => setTimeout(resolve, 120));
    }
    window.scrollTo(0, document.documentElement.scrollHeight);
    await new Promise((resolve) => setTimeout(resolve, 900));
    await Promise.all([...document.images].map((image) => (image.complete ? null : new Promise((resolve) => image.addEventListener('load', resolve, { once: true })))));
    window.scrollTo(0, 0);
    await new Promise((resolve) => setTimeout(resolve, 200));
  });
}

async function shoot(page: Page, name: string, full: boolean) {
  await page.evaluate(() => document.fonts.ready);
  if (full) await settle(page);
  await page.screenshot({ path: join(dir!, `design001-${name}.png`), fullPage: full });
}

export function designShots(hero: 'a' | 'b') {
  test.describe(`DESIGN001 の絵（案 ${hero.toUpperCase()}）`, () => {
    test.skip(!dir, 'LD_SHOTS_DIR があるときだけ撮る');
    test.use({ deviceScaleFactor: 1 });
    test.beforeEach(async ({ page }) => {
      await keepLocal(page);
    });

    for (const { lang, prefix } of LANGS) {
      for (const { width, height } of SIZES) {
        test(`LP 案 ${hero}：${lang} 幅${width}`, async ({ page }) => {
          await page.setViewportSize({ width, height });
          await signInOperator(page);
          await page.goto(`${prefix}/`);
          await expect(page.locator(`[data-landing] [data-hero="${hero}"]`)).toBeVisible();
          await shoot(page, `lp-${hero}-${lang}-${width}-top`, false);
          await shoot(page, `lp-${hero}-${lang}-${width}`, true);
        });

        if (hero === 'a') {
          test(`準備中のページ：${lang} 幅${width}`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await page.goto(`${prefix}/`);
            await expect(page.locator('[data-want]')).toBeVisible();
            await shoot(page, `soon-${lang}-${width}-top`, false);
            await shoot(page, `soon-${lang}-${width}`, true);
          });
        }
      }
    }

    test(`LP 案 ${hero}：ja 幅1920 の最初の画面`, async ({ page }) => {
      await page.setViewportSize({ width: 1920, height: 1080 });
      await signInOperator(page);
      await page.goto('/');
      await expect(page.locator('[data-landing]')).toBeVisible();
      await shoot(page, `lp-${hero}-ja-1920-top`, false);
    });

    if (hero === 'a') {
      test('準備中のページ：ja 幅1920 の最初の画面', async ({ page }) => {
        await page.setViewportSize({ width: 1920, height: 1080 });
        await page.goto('/');
        await shoot(page, 'soon-ja-1920-top', false);
      });

      // 題の「、」「。」の後ろの詰まり方を、text-spacing-trim が効くエンジン（Chromium）と、効かないエンジンで見比べる
      for (const [name, engine] of [
        ['chromium', chromium],
        ['firefox', firefox],
        ['webkit', webkit],
      ] as const) {
        test(`題の約物の詰まり方：${name}`, async ({ baseURL }) => {
          const browser = await engine.launch();
          const page = await browser.newPage({ viewport: { width: 820, height: 700 }, locale: 'ja-JP', baseURL });
          await keepLocal(page);
          await page.goto('/');
          await page.evaluate(() => document.fonts.ready);
          await page.screenshot({ path: join(dir!, `design001-title-ja-820-${name}.png`), clip: { x: 0, y: 0, width: 820, height: 420 } });
          await page.setViewportSize({ width: 390, height: 700 });
          await page.screenshot({ path: join(dir!, `design001-title-ja-390-${name}.png`), clip: { x: 0, y: 0, width: 390, height: 420 } });
          await browser.close();
        });
      }

      // 骨組みを変えたので、同じ骨組みのほかのページも見る
      for (const { width, height } of [SIZES[0], SIZES[2]]) {
        test(`作る、商品：ja 幅${width} の最初の画面`, async ({ page }) => {
          await page.setViewportSize({ width, height });
          await signInOperator(page);
          await page.goto('/make');
          await expect(page.locator('[data-make]')).toBeVisible();
          await shoot(page, `make-ja-${width}-top`, false);
          await page.goto('/products');
          await expect(page.locator('h1')).toBeVisible();
          await shoot(page, `products-ja-${width}-top`, false);
        });
      }

      test('LP：動きを減らす設定（prefers-reduced-motion）', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.setViewportSize({ width: 1440, height: 900 });
        await signInOperator(page);
        await page.goto('/');
        await expect(page.locator('[data-landing]')).toBeVisible();
        // 下まで見ないで全体を撮る。動きを減らす設定では、最初から全部が出ている
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({ path: join(dir!, 'design001-lp-a-ja-1440-reduced-motion.png'), fullPage: true });
      });

      test('準備中のページ：送っている間、送った後、失敗', async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto('/');
        const want = page.locator('[data-want]');
        // 失敗：空のまま送る
        await want.getByRole('button', { name: /.+/ }).last().click();
        await want.getByRole('alert').scrollIntoViewIfNeeded();
        await page.screenshot({ path: join(dir!, 'design001-soon-ja-390-error.png') });
        // 送っている間：返事を止めておく
        let release = () => {};
        const held = new Promise<void>((resolve) => (release = resolve));
        await page.route('**/api/want', async (route) => {
          await held;
          await route.fulfill({ status: 201, contentType: 'application/json', body: '{"ok":true}' });
        });
        await want.locator('textarea[name="want"]').fill('見本');
        await want.locator('button[type="submit"]').click();
        await expect(want.locator('[data-busy]')).toBeVisible();
        await page.screenshot({ path: join(dir!, 'design001-soon-ja-390-sending.png') });
        release();
        await expect(want.getByRole('status')).toBeVisible();
        await page.waitForTimeout(400);
        await want.getByRole('status').scrollIntoViewIfNeeded();
        await page.screenshot({ path: join(dir!, 'design001-soon-ja-390-sent.png') });
      });
    }
  });
}
