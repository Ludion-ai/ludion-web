// DESIGN003 の画面のスクリーンショット（ログインした人の帯、頼んだ物、作られた物）。ふだんの npm test では撮らない。
// 撮る：LD_SHOTS_DIR=<内部の置き場の docs/screens> npx playwright test --project=live e2e/shots-third.live.spec.ts
// 名前は design003-<画面>-<言語>-<幅>[-top].png。

import { expect, firefox, test, webkit, type Page } from '@playwright/test';
import { join } from 'node:path';
import { SOON_PEOPLE } from '../scripts/soon-fixture.mjs';
import { LANGS, SHOTS_DIR, SIZES, shoot } from './design-shots';
import { keepLocal, loginAs, signInAs, signInOperator } from './soon-helpers';
import { Visitor, ownOrigin } from './visitor';

const TASK = 'design003';
const snap = (page: Page, name: string, full: boolean) => shoot(page, name, full, TASK);

test.describe('DESIGN003 の絵（live）', () => {
  test.skip(!SHOTS_DIR, 'LD_SHOTS_DIR があるときだけ撮る');
  test.use({ deviceScaleFactor: 1 });
  test.beforeEach(async ({ page }) => {
    await keepLocal(page);
  });

  /** 絵に出す1件（「読みました」にした物）の番号。 */
  let read = '';
  /** 見本の返事を置いた1件の番号。 */
  let replied = '';

  // 見本：会員が3つ頼み、運営が1つを「読みました」にする。その先の進み具合（設計している、作っている、送った）は、絵にも出さない。
  // 返事は、主な絵には出さない（運営が書いていない返事を、あるように見せない）。返事のある形は、「見本の返事です」と書いた1枚だけで見せる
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
    [read, , replied] = [wants[0].id, wants[1].id, wants[2].id];
    const operator = new Visitor();
    await loginAs(operator, SOON_PEOPLE.operator.login);
    expect((await operator.post(`/api/review/wants/${read}/status`, { status: 'read' })).status).toBe(200);
    expect((await operator.post(`/api/review/wants/${replied}/reply`, { reply: 'これは、見本の返事です。運営が書いた返事は、ここに出ます。' })).status).toBe(200);
  });

  for (const { lang, prefix } of LANGS) {
    for (const { width, height } of SIZES) {
      test(`ハブ、頼んだ物、1件：${lang} 幅${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await signInAs(page, SOON_PEOPLE.member.login);
        await page.goto(`${prefix}/home`);
        await expect(page.locator('[data-want-item]').first()).toBeVisible();
        await snap(page, `hub-${lang}-${width}-top`, false);
        await snap(page, `hub-${lang}-${width}`, true);
        await page.goto(`${prefix}/requests`);
        await expect(page.locator('[data-want-item]')).toHaveCount(3);
        await snap(page, `requests-${lang}-${width}-top`, false);
        await snap(page, `requests-${lang}-${width}`, true);
        await page.goto(`${prefix}/requests/${read}`);
        // 中身が届いてから撮る（届く前も、同じ大きさの流れが出ているため、今の段の印を待つ）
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
        await page.goto(`${prefix}/made/lamp`);
        await expect(page.locator('[data-made-item="lamp"]')).toBeVisible();
        await snap(page, `made-lamp-${lang}-${width}-top`, false);
        await snap(page, `made-lamp-${lang}-${width}`, true);
      });
    }
  }

  test('ほかの物、ログインしていない人、見本の返事、運営の欄：ja', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    // ログインしていない人：帯は出ない。上の帯に「作られた物」が増える
    await page.goto('/');
    await expect(page.locator('[data-dock]')).toBeHidden();
    await snap(page, 'lp-ja-1440-top', false);
    await page.goto('/made/keypad-4');
    await snap(page, 'made-keypad-4-anon-ja-1440', true);
    // ログインした人：白い地の上の帯（作る）、ほかの物
    await signInAs(page, SOON_PEOPLE.member.login);
    await page.goto('/make');
    await expect(page.locator('[data-dock]')).toBeVisible();
    await snap(page, 'make-ja-1440-top', false);
    await page.goto('/made/keypad-knob');
    await snap(page, 'made-keypad-knob-ja-1440', true);
    await page.goto('/made/light-3');
    await snap(page, 'made-light-3-ja-1440', true);
    await page.goto(`/requests/${replied}`);
    await expect(page.locator('[data-request-reply]')).toContainText('見本の返事');
    await snap(page, 'request-ja-1440-reply-sample', true);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/make');
    await expect(page.locator('[data-dock]')).toBeVisible();
    await snap(page, 'make-ja-390-top', false);
    await page.goto(`/requests/${replied}`);
    await expect(page.locator('[data-request-reply]')).toContainText('見本の返事');
    await snap(page, 'request-ja-390-reply-sample', true);
  });

  test('運営の画面：返事を書く欄（ja 幅1440）', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInOperator(page);
    await page.goto('/admin/wants');
    await expect(page.locator('[data-want-reply]').first()).toBeVisible();
    await snap(page, 'ops-wants-ja-1440', true);
  });

  test('帯を大きく（ja）：暗い舞台の上と、白い地の上', async ({ page }) => {
    await signInAs(page, SOON_PEOPLE.member.login);
    for (const { width, height } of [SIZES[2], SIZES[0]]) {
      await page.setViewportSize({ width, height });
      await page.goto('/home');
      await expect(page.locator('[data-dock]')).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const dock = page.locator('[data-dock]');
      const box = (await dock.boundingBox())!;
      const pad = 40;
      const clip = { x: Math.max(0, box.x - pad), y: Math.max(0, box.y - pad), width: Math.min(width, box.width + pad * 2), height: Math.min(height, box.height + pad * 2) };
      await page.screenshot({ path: join(SHOTS_DIR!, `${TASK}-dock-stage-ja-${width}.png`), clip });
      // 白い地と、頼んだ物の字の上へ
      await page.evaluate(() => window.scrollTo(0, document.querySelector('[data-wants]')!.getBoundingClientRect().top + window.scrollY - 200));
      await page.waitForTimeout(300);
      await page.screenshot({ path: join(SHOTS_DIR!, `${TASK}-dock-white-ja-${width}.png`), clip });
    }
  });

  // ほかのエンジン（Firefox、WebKit）での見え方。屈折は効かず、ぼかしのガラスに落ちる
  for (const [name, engine] of [
    ['firefox', firefox],
    ['webkit', webkit],
  ] as const) {
    for (const { width, height } of [SIZES[0], SIZES[2]]) {
      test(`${name}：ハブ、頼んだ物の1件、作られた物（ja 幅${width}）`, async ({ baseURL }) => {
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
        await page.goto(`/requests/${read}`);
        // 中身が届いてから撮る（届く前も、同じ大きさの流れが出ているため、今の段の印を待つ）
        await expect(page.locator('[data-request-steps] [aria-current="step"]')).toBeVisible();
        await page.waitForLoadState('networkidle');
        await page.screenshot({ path: join(SHOTS_DIR!, `${TASK}-request-ja-${width}-top-${name}.png`) });
        await page.goto('/made');
        await expect(page.locator('[data-made-card]')).toHaveCount(4);
        await page.waitForLoadState('networkidle');
        await page.screenshot({ path: join(SHOTS_DIR!, `${TASK}-made-ja-${width}-top-${name}.png`) });
        await browser.close();
      });
    }
  }
});
