// DESIGN003：ガラス。Chromium では、ふちでうしろの物が曲がって見える（屈折）。ほかのエンジンでは、今までのガラス（ぼかし）のまま。
// ガラスの上の字の読みやすさは、計算の色ではなく、うしろの物と重なって実際に描かれた画素で測る。

import { expect, firefox, test, webkit, type Locator, type Page } from '@playwright/test';
import sharp from 'sharp';
import { SOON_PEOPLE } from '../scripts/soon-fixture.mjs';
import { WIDTHS } from './design-landing';
import { keepLocal, signInAs } from './soon-helpers';
import { ask, clear, visitorOf } from './third-helpers';

test.use({ deviceScaleFactor: 1 });
test.beforeEach(async ({ page }) => {
  await keepLocal(page);
});

/** sRGB の相対輝度。 */
const luminance = ([r, g, b]: number[]) => {
  const [x, y, z] = [r, g, b].map((value) => (value / 255 <= 0.03928 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * x + 0.7152 * y + 0.0722 * z;
};

/**
 * ガラスの上の字の、いちばん悪いコントラスト。字とアイコンを透明にして撮り、字ごとに、その字の色と、その字のあった所の地の画素を1つずつ比べ、いちばん悪い値を取る。
 * 明るい字（暗いガラスの上）は、いちばん明るい画素が、暗い字（今いる所の白い印の上。DESIGN005）は、いちばん暗い画素が、いちばん悪い値になる。
 * うしろの光は動くので、間を空けて3回撮り、いちばん悪い値を返す。
 */
async function worstContrast(page: Page, glass: Locator, labels: string) {
  const marks = await glass.locator(labels).evaluateAll((nodes) =>
    nodes
      // 描かれている物だけ（display: none の中の字は、見えないので測らない。ログインした人のモバイルでは、上の帯の道が隠れる）
      .filter((node) => node.getClientRects().length > 0)
      .filter((node) => (node.textContent ?? '').trim() !== '' || node.tagName.toLowerCase() === 'svg')
      .map((node) => {
        const box = node.getBoundingClientRect();
        return { colour: (getComputedStyle(node).color.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number), x: Math.floor(box.x), y: Math.floor(box.y), width: Math.ceil(box.width), height: Math.ceil(box.height) };
      }),
  );
  expect(marks.length).toBeGreaterThan(0);
  await glass.evaluate((node) => node.setAttribute('data-measure', ''));
  const style = await page.addStyleTag({ content: '[data-measure] * { color: transparent !important; stroke: transparent !important; }' });
  let worst = Infinity;
  for (let frame = 0; frame < 3; frame += 1) {
    if (frame > 0) await page.waitForTimeout(700);
    const { data, info } = await sharp(await page.screenshot()).raw().toBuffer({ resolveWithObject: true });
    for (const mark of marks) {
      const ink = luminance(mark.colour);
      let seen = 0;
      for (let y = Math.max(0, mark.y); y < Math.min(info.height, mark.y + mark.height); y += 1) {
        for (let x = Math.max(0, mark.x); x < Math.min(info.width, mark.x + mark.width); x += 1) {
          const at = (y * info.width + x) * info.channels;
          const ground = luminance([data[at], data[at + 1], data[at + 2]]);
          worst = Math.min(worst, (Math.max(ink, ground) + 0.05) / (Math.min(ink, ground) + 0.05));
          seen += 1;
        }
      }
      // 字の場所が画面の外なら、測れていない
      expect(seen, `${mark.x},${mark.y}`).toBeGreaterThan(0);
    }
  }
  await style.evaluate((node) => (node as HTMLElement).remove());
  await glass.evaluate((node) => node.removeAttribute('data-measure'));
  return worst;
}

// DESIGN005：ガラスは、モバイルの下の帯、入口の上の帯、入口の書く欄だけ（PC の左の列、作業のページの上の帯、ハブの書く欄は、白い地の上なのでガラスにしない）
test('Chromium：モバイルの下の帯、入口の上の帯、入口の書く欄で、ふちの屈折が効く', async ({ page }) => {
  await signInAs(page, SOON_PEOPLE.member.login);
  const lensed = async (selector: string) => {
    const glass = page.locator(selector).first();
    await expect(glass, selector).toHaveAttribute('data-lens', 'on');
    const filter = await glass.evaluate((node) => (node as HTMLElement).style.backdropFilter);
    expect(filter, selector).toMatch(/^url\("?#[\w-]+"?\) saturate\(180%\)$/);
    // 屈折の地図（SVG のフィルター）が、ページの中にある
    await expect(page.locator(`filter#${/#([\w-]+)/.exec(filter)![1]} feDisplacementMap`)).toHaveCount(1);
  };
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/home', { waitUntil: 'networkidle' });
  await lensed('[data-dock]');
  // ハブの書く欄は、白い紙（透かさない）
  await expect(page.locator('[data-hub-top] [data-composer]')).toBeVisible();
  await expect(page.locator('[data-hub-top] [data-composer]')).not.toHaveAttribute('data-lens');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/welcome', { waitUntil: 'networkidle' });
  await lensed('[data-bar]');
  await lensed('[data-hero] [data-composer]');
});

for (const [name, engine] of [
  ['firefox', firefox],
  ['webkit', webkit],
] as const) {
  test(`${name}：屈折は使わず、今までのガラス（ぼかし）のまま。帯は同じ場所に出る`, async ({ baseURL }) => {
    const browser = await engine.launch();
    // 下の帯がガラスなのは、モバイルの幅（DESIGN005）
    const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await keepLocal(page);
    await signInAs(page, SOON_PEOPLE.member.login);
    await page.goto('/home', { waitUntil: 'networkidle' });
    const dock = page.locator('[data-dock]');
    await expect(dock).toBeVisible();
    await expect(dock).not.toHaveAttribute('data-lens');
    expect(await dock.evaluate((node) => (node as HTMLElement).style.backdropFilter)).toBe('');
    expect(await dock.evaluate((node) => getComputedStyle(node).backdropFilter || getComputedStyle(node).getPropertyValue('-webkit-backdrop-filter'))).toContain('blur(');
    await expect(page.locator('svg filter')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await browser.close();
  });
}

// 描画と測定を幅ごとに独立させる。前の幅でのスクロールや読み込み時間を次へ持ち越さない。
for (const { width, height } of WIDTHS) {
  test(`幅${width}：ガラスの上の字のコントラスト（描かれた画素で測る）：暗い面の上でも、白い地の上でも、いちばん明るい絵の上でも 4.5 以上`, async ({ page }) => {
    const member = await visitorOf('member');
    await clear(member);
    await ask(member, { want: 'コントラストを測る物' });
    await signInAs(page, SOON_PEOPLE.member.login);
    const measure = async (label: string, glass: Locator, labels: string) => {
      const ratio = await worstContrast(page, glass, labels);
      console.log(`D3-CONTRAST ${label} ${ratio.toFixed(2)}`);
      expect(ratio, label).toBeGreaterThanOrEqual(4.5);
    };
    /** 帯の真ん中に、その物の真ん中が来るまでスクロールする。 */
    const behind = async (glass: string, target: string, at = 0.5) => {
      await page.evaluate(
        ({ glass, target, at }) => {
          const box = document.querySelector(target)!.getBoundingClientRect();
          const bar = document.querySelector(glass)!.getBoundingClientRect();
          window.scrollTo(0, window.scrollY + box.top + box.height * at - (bar.top + bar.height / 2));
        },
        { glass, target, at },
      );
      await page.waitForTimeout(200);
    };
    const DOCK_LABELS = 'a > span:last-child, a > svg';
    const BAR_LABELS = 'a:not([href$="/account"])';
    try {
      await page.setViewportSize({ width, height });
      // 入口の上の帯（暗いガラスのカプセル）：暗い舞台の上と、白い段の上
      await page.goto('/welcome', { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      await measure(`bar stage ${width}`, page.locator('[data-bar]'), BAR_LABELS);
      await page.evaluate(() => window.scrollTo(0, document.querySelector('[data-hero]')!.getBoundingClientRect().bottom + window.scrollY + 40));
      await page.waitForTimeout(200);
      await measure(`bar white ${width}`, page.locator('[data-bar]'), BAR_LABELS);
      if (width < 1024) {
        // モバイルの下の帯（暗いガラス。今いる所は、アイコンのうしろの白い印）：白い地の上、書く欄（白い紙と影）の上、いちばん明るい絵の上
        await page.goto('/home', { waitUntil: 'networkidle' });
        await expect(page.locator('[data-want-item]')).toHaveCount(1);
        await behind('[data-dock]', '[data-wants]');
        await measure(`dock white ${width}`, page.locator('[data-dock]'), DOCK_LABELS);
        await behind('[data-dock]', '[data-composer]');
        await measure(`dock composer ${width}`, page.locator('[data-dock]'), DOCK_LABELS);
        // 小さなランプの絵（白い地の上の、明るい物）。作られた物の一覧で、帯のうしろへ
        await page.goto('/made', { waitUntil: 'networkidle' });
        await behind('[data-dock]', '[data-made-card="lamp"] img');
        await measure(`dock picture ${width}`, page.locator('[data-dock]'), DOCK_LABELS);
      }
    } finally {
      await clear(member);
    }
  });
}
