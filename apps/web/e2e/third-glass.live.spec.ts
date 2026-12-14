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
 * ガラスの上の字の、いちばん悪いコントラスト。字とアイコンを透明にして撮り、字のあった所の地のうち、いちばん明るい画素と、字の色を比べる。
 */
async function worstContrast(page: Page, glass: Locator, labels: string) {
  const colour = await glass
    .locator(labels)
    .first()
    .evaluate((node) => (getComputedStyle(node).color.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number));
  const boxes = await glass.locator(labels).evaluateAll((nodes) =>
    nodes.map((node) => {
      const box = node.getBoundingClientRect();
      return { x: Math.floor(box.x), y: Math.floor(box.y), width: Math.ceil(box.width), height: Math.ceil(box.height) };
    }),
  );
  await glass.evaluate((node) => node.setAttribute('data-measure', ''));
  const style = await page.addStyleTag({ content: '[data-measure] * { color: transparent !important; stroke: transparent !important; }' });
  const shot = await page.screenshot();
  await style.evaluate((node) => (node as HTMLElement).remove());
  await glass.evaluate((node) => node.removeAttribute('data-measure'));
  const { data, info } = await sharp(shot).raw().toBuffer({ resolveWithObject: true });
  let brightest = 0;
  for (const box of boxes) {
    for (let y = Math.max(0, box.y); y < Math.min(info.height, box.y + box.height); y += 1) {
      for (let x = Math.max(0, box.x); x < Math.min(info.width, box.x + box.width); x += 1) {
        const at = (y * info.width + x) * info.channels;
        brightest = Math.max(brightest, luminance([data[at], data[at + 1], data[at + 2]]));
      }
    }
  }
  return (luminance(colour) + 0.05) / (brightest + 0.05);
}

test('Chromium：帯、上の帯、書く欄で、ふちの屈折が効く', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signInAs(page, SOON_PEOPLE.member.login);
  await page.goto('/home', { waitUntil: 'networkidle' });
  for (const selector of ['[data-dock]', '[data-bar]', '[data-composer]']) {
    const glass = page.locator(selector).first();
    await expect(glass, selector).toHaveAttribute('data-lens', 'on');
    const filter = await glass.evaluate((node) => (node as HTMLElement).style.backdropFilter);
    expect(filter, selector).toMatch(/^url\("?#[\w-]+"?\) saturate\(180%\)$/);
    // 屈折の地図（SVG のフィルター）が、ページの中にある
    await expect(page.locator(`filter#${/#([\w-]+)/.exec(filter)![1]} feDisplacementMap`)).toHaveCount(1);
  }
});

for (const [name, engine] of [
  ['firefox', firefox],
  ['webkit', webkit],
] as const) {
  test(`${name}：屈折は使わず、今までのガラス（ぼかし）のまま。帯は同じ場所に出る`, async ({ baseURL }) => {
    const browser = await engine.launch();
    const context = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } });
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

test('ガラスの上の字のコントラスト（描かれた画素で測る）：白い地の上でも、いちばん明るい絵の上でも 4.5 以上', async ({ page }) => {
  const member = await visitorOf('member');
  await clear(member);
  const id = await ask(member, { want: 'コントラストを測る物' });
  await signInAs(page, SOON_PEOPLE.member.login);
  const measure = async (label: string, glass: Locator, labels: string) => {
    const ratio = await worstContrast(page, glass, labels);
    console.log(`D3-CONTRAST ${label} ${ratio.toFixed(2)}`);
    expect(ratio, label).toBeGreaterThanOrEqual(4.5);
  };
  const DOCK_LABELS = 'a > span:last-child, a > svg';
  for (const { width, height } of [WIDTHS[0], WIDTHS[2]]) {
    await page.setViewportSize({ width, height });
    // 暗い舞台の上
    await page.goto('/home', { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await measure(`dock stage ${width}`, page.locator('[data-dock]'), DOCK_LABELS);
    // 白い地の上：頼んだ物の一覧を、帯のうしろへ
    await page.evaluate(() => window.scrollTo(0, document.querySelector('[data-wants]')!.getBoundingClientRect().top + window.scrollY));
    await page.waitForTimeout(200);
    await measure(`dock white ${width}`, page.locator('[data-dock]'), DOCK_LABELS);
    // 上の帯の字（名前と、言語の切り替え）。アバターの絵は、字ではないので測らない
    await measure(`bar white ${width}`, page.locator('[data-bar]'), 'a:not([href$="/account"])');
    // いちばん明るい絵（小さなランプの絵の、明るい地）の上
    await page.goto('/made/lamp', { waitUntil: 'networkidle' });
    await page.evaluate(() => {
      const cover = document.querySelector('[data-made-cover] img')!.getBoundingClientRect();
      const dock = document.querySelector('[data-dock]')!.getBoundingClientRect();
      window.scrollTo(0, window.scrollY + cover.top + cover.height / 4 - dock.top);
    });
    await page.waitForTimeout(200);
    await measure(`dock picture ${width}`, page.locator('[data-dock]'), DOCK_LABELS);
    // 進み具合の板（暗い舞台の光の上）
    await page.goto(`/requests/${id}`, { waitUntil: 'networkidle' });
    await expect(page.locator('[data-request-steps] [aria-current="step"]')).toBeVisible();
    // 板の全体を、上の帯と下の帯（ドック）の間に出してから測る
    await page.evaluate(() => window.scrollTo(0, document.querySelector('[data-request-status]')!.getBoundingClientRect().top + window.scrollY - 88));
    await page.waitForTimeout(200);
    await measure(`steps panel ${width}`, page.locator('[data-request-status]'), 'h2, li p');
  }
  await clear(member);
});
