// DESIGN002 の画面のスクリーンショット（入口とハブ）。ふだんの npm test では撮らない。
// 撮る：LD_SHOTS_DIR=<内部の置き場の docs/screens> npx playwright test --project=live --project=soon e2e/shots-design

import { expect, firefox, test, webkit } from '@playwright/test';
import { SOON_PEOPLE } from '../scripts/soon-fixture.mjs';
import { copy } from '../src/copy';
import { LANGS, SHOTS_DIR, SIZES, shoot } from './design-shots';
import { keepLocal, loginAs, signInAs } from './soon-helpers';
import { Visitor, ownOrigin } from './visitor';

test.describe('DESIGN002 の絵（live：入口とハブ）', () => {
  test.skip(!SHOTS_DIR, 'LD_SHOTS_DIR があるときだけ撮る');
  test.use({ deviceScaleFactor: 1 });
  test.beforeEach(async ({ page }) => {
    await keepLocal(page);
  });

  // ハブに出す見本：会員が3つ頼み、運営が1つを「読みました」にする。
  // 設計と製造はまだ始まっていないので、その先の進み具合（設計している、作っている、送った）は、絵にも出さない
  test.beforeAll(async () => {
    const member = new Visitor();
    await loginAs(member, SOON_PEOPLE.member.login);
    const own = async () => ((await (await member.fetch('/api/account/wants')).json()) as { wants: { id: string }[] }).wants;
    for (const { id } of await own()) expect((await member.fetch(`/api/account/wants/${id}`, { method: 'DELETE', headers: { Origin: ownOrigin() } })).status).toBe(204);
    for (const want of ['机の端に付く、小さな明かり。手を近づけると点く。', '植木の土が乾いたら、光って知らせる札。', 'キーが4つの、左手用のキーボード。']) {
      expect((await member.post('/api/want', { want, lang: 'ja' })).status).toBe(201);
    }
    const operator = new Visitor();
    await loginAs(operator, SOON_PEOPLE.operator.login);
    const wants = await own();
    expect(wants).toHaveLength(3);
    expect((await operator.post(`/api/review/wants/${wants[2].id}/status`, { status: 'read' })).status).toBe(200);
  });

  for (const { lang, prefix } of LANGS) {
    for (const { width, height } of SIZES) {
      test(`入口：${lang} 幅${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await page.goto(`${prefix}/`);
        await expect(page.locator('[data-landing] [data-hero]')).toBeVisible();
        await shoot(page, `lp-${lang}-${width}-top`, false);
        await shoot(page, `lp-${lang}-${width}`, true);
      });

      test(`ハブ：${lang} 幅${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await signInAs(page, SOON_PEOPLE.member.login);
        await page.goto(`${prefix}/`);
        await expect(page).toHaveURL(new RegExp(`${prefix}/home$`));
        await expect(page.locator('[data-want-item]').first()).toBeVisible();
        await shoot(page, `hub-${lang}-${width}-top`, false);
        await shoot(page, `hub-${lang}-${width}`, true);
      });
    }
  }

  test('入口：ja 幅1920 の最初の画面', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto('/');
    await shoot(page, 'lp-ja-1920-top', false);
  });

  test('入口：少し下へ動かした所（上の帯のガラスと、絵の動き）', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(page.locator('[data-landing] [data-hero]')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.mouse.wheel(0, 360);
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${SHOTS_DIR}/design002-lp-ja-1440-scrolled.png` });
    await page.mouse.wheel(0, 700);
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${SHOTS_DIR}/design002-lp-ja-1440-scrolled-2.png` });
  });

  test('入口：動きを減らす設定', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    // 下まで見ないで全体を撮る。動きを減らす設定では、最初から全部が出ている
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `${SHOTS_DIR}/design002-lp-ja-1440-reduced-motion.png`, fullPage: true });
  });

  // ほかのエンジン（Firefox、WebKit）での見え方：ふちを溶かす絵、重ねる絵、ガラス
  for (const [name, engine] of [
    ['firefox', firefox],
    ['webkit', webkit],
  ] as const) {
    for (const { width, height } of [SIZES[0], SIZES[2]]) {
      test(`${name} 幅${width}：入口の最初の画面、作られた物、ハブの最初の画面`, async ({ baseURL }) => {
        const browser = await engine.launch();
        const context = await browser.newContext({ viewport: { width, height }, locale: 'ja-JP', baseURL, deviceScaleFactor: 1 });
        const page = await context.newPage();
        await keepLocal(page);
        await page.goto('/', { waitUntil: 'networkidle' });
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({ path: `${SHOTS_DIR}/design002-lp-ja-${width}-top-${name}.png` });
        await page.locator('[data-made]').scrollIntoViewIfNeeded();
        await page.locator('[data-made] img').last().scrollIntoViewIfNeeded();
        await page.waitForTimeout(1500);
        await page.locator('[data-made] h2').evaluate((node) => window.scrollTo(0, node.getBoundingClientRect().top + window.scrollY - 120));
        await page.waitForTimeout(600);
        await page.screenshot({ path: `${SHOTS_DIR}/design002-lp-ja-${width}-made-${name}.png` });
        await signInAs(page, SOON_PEOPLE.member.login);
        await page.goto('/home', { waitUntil: 'networkidle' });
        await expect(page.locator('[data-want-item]').first()).toBeVisible();
        await page.screenshot({ path: `${SHOTS_DIR}/design002-hub-ja-${width}-top-${name}.png` });
        await browser.close();
      });
    }
  }

  test('登録の画面（名前を決める）：ja 幅1440 と 390', async ({ page }) => {
    const google = new Visitor();
    expect((await google.googleLogin(`shot${Date.now().toString(36)}`)).headers.get('location')).toBe('/signup');
    await page.context().addCookies([...google.cookies].map(([name, value]) => ({ name, value, url: ownOrigin() })));
    for (const { width, height } of [SIZES[2], SIZES[0]]) {
      await page.setViewportSize({ width, height });
      await page.goto('/signup');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.getByLabel(copy.signup.label)).not.toHaveValue('');
      // 名前の確かめが終わってから撮る（「確かめています」のままの絵にしない）
      await expect(page.getByText(copy.account.handle.ok, { exact: true })).toBeVisible();
      await shoot(page, `signup-ja-${width}-top`, false);
    }
  });

  for (const { width, height } of [SIZES[0], SIZES[2]]) {
    test(`作る、商品、ログイン：ja 幅${width} の最初の画面`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto('/make');
      await expect(page.locator('[data-make]')).toBeVisible();
      await shoot(page, `make-ja-${width}-top`, false);
      await page.goto('/products');
      await expect(page.locator('h1')).toBeVisible();
      await shoot(page, `products-ja-${width}-top`, false);
      await page.goto('/login');
      await expect(page.locator('h1')).toBeVisible();
      await shoot(page, `login-ja-${width}-top`, false);
    });
  }
});
