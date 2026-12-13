// 新しいサイトの見た目（DESIGN001）。SITE_MODE が "soon" のサーバーで流す。
// 文の直し（SOON002 の中身）、骨組み、入口（LP の案 A）、準備中のページ。案 B は design-b.soonb.spec.ts

import { expect, test } from '@playwright/test';
import { copy } from '../src/copy';
import { copyEn } from '../src/copy.en';
import { keepLocal, signInOperator } from './soon-helpers';

test.beforeEach(async ({ page }) => {
  await keepLocal(page);
});

test.describe('文の直し（SOON002 の中身）', () => {
  test('公開の文に「工場」がない（日本語と英語、llms.txt）', async ({ request }) => {
    for (const path of ['/', '/en', '/llms.txt']) {
      const body = await (await request.get(path)).text();
      expect(body, path).not.toMatch(/工場|factory/i);
    }
    expect(copy.site.landing.steps[2].title).toBe('作って、届ける。');
    expect(copyEn.site.landing.steps[2].title).toBe('We make it and deliver it.');
  });

  test('まとめて作りたい人への1行：準備中のページの欲しい物の欄に、日本語と英語で出る', async ({ page }) => {
    for (const [path, text] of [
      ['/', copy.soon.want],
      ['/en', copyEn.soon.want],
    ] as const) {
      await page.goto(path);
      const want = page.locator('[data-want]');
      await expect(want.locator('[data-bulk]'), path).toHaveText(text.bulk);
      await expect(want.locator('[data-bulk]'), path).toBeVisible();
      // 読み上げでは、欲しい物の入力の説明として読まれる
      await expect(want.getByLabel(text.want), path).toHaveAccessibleDescription(text.bulk);
    }
    expect(copy.soon.want.bulk).toBe('同じ物を何台か作りたい人、自分のお客さんに届けたい人も、そう書いてください。');
    expect(copyEn.soon.want.bulk).toBe('If you want several of the same thing, or want to deliver it to your own customers, tell us that too.');
  });

  test('まとめて作りたい人への1行：「作る」の最初の段に、日本語と英語で出る。次の段には出ない', async ({ page }) => {
    await signInOperator(page);
    for (const [path, text, next] of [
      ['/make', copy.soon.want, copy.site.make.next],
      ['/en/make', copyEn.soon.want, copyEn.site.make.next],
    ] as const) {
      await page.goto(path);
      const make = page.locator('[data-make]');
      await expect(make).toHaveAttribute('data-step', 'want');
      await expect(make.locator('[data-bulk]'), path).toHaveText(text.bulk);
      await expect(make.getByLabel(text.want), path).toHaveAccessibleDescription(text.bulk);
      await make.getByLabel(text.want).fill('見本：同じ物を3台');
      await make.getByRole('button', { name: next }).click();
      await expect(make).toHaveAttribute('data-step', 'now');
      await expect(make.locator('[data-bulk]'), path).toHaveCount(0);
    }
  });
});
