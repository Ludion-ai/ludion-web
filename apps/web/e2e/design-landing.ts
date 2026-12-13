// 新しいサイトの入口（LP）の見た目と速さの確かめ（DESIGN001）。1段目の案 A は soon、案 B は soonb のサーバーで、同じ中身を流す。

import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { gzipSync } from 'node:zlib';
import { copy } from '../src/copy';
import { copyEn } from '../src/copy.en';
import { keepLocal, signInOperator } from './soon-helpers';

export const WIDTHS = [
  { width: 390, height: 844 },
  { width: 820, height: 1180 },
  { width: 1440, height: 900 },
] as const;

/** 上の帯の高さ（SPEC.md 2 の spacing-bar）。 */
export const BAR = 56;

/** 下まで見てから、上へ戻る。見えたときに現れる物と、遅れて読む絵を、出しきる。 */
export async function scrollThrough(page: Page) {
  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += Math.round(window.innerHeight / 2)) {
      window.scrollTo(0, y);
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    window.scrollTo(0, document.documentElement.scrollHeight);
    await new Promise((resolve) => setTimeout(resolve, 800));
    window.scrollTo(0, 0);
    await new Promise((resolve) => setTimeout(resolve, 200));
  });
}

/** axe-core の critical と serious が 0、横へのはみ出しが 0、h1 が1つ。全部の段を出してから見る。 */
export async function checkScreen(page: Page, label: string) {
  await expect(page.locator('h1'), label).toHaveCount(1);
  await scrollThrough(page);
  const { violations } = await new AxeBuilder({ page }).analyze();
  const blocking = violations.filter((v) => v.impact === 'critical' || v.impact === 'serious').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  expect(blocking, label).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, label).toBeLessThanOrEqual(0);
}

/** 読み込みからの layout-shift を数えはじめる（ページを開く前に呼ぶ）。 */
export const watchCls = (page: Page) =>
  page.addInitScript(() => {
    const state = { cls: 0 };
    (window as unknown as { __cls: typeof state }).__cls = state;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!entry.hadRecentInput) state.cls += entry.value;
    }).observe({ type: 'layout-shift', buffered: true });
  });
export const readCls = (page: Page) => page.evaluate(() => (window as unknown as { __cls: { cls: number } }).__cls.cls);

/** 題の行ごとの字の数（日本語）。1〜2字だけの行や、「。」だけの行がないことを確かめるため。 */
export const titleLines = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('h1, h2')].map((heading) => {
      const lines = new Map<number, string>();
      const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = node.textContent ?? '';
        for (let index = 0; index < text.length; index += 1) {
          if (text[index].trim() === '') continue;
          const range = document.createRange();
          range.setStart(node, index);
          range.setEnd(node, index + 1);
          const top = Math.round(range.getBoundingClientRect().top);
          lines.set(top, (lines.get(top) ?? '') + text[index]);
        }
      }
      return [...lines.values()];
    }),
  );

/** Tab だけで進み、止まった所を順に集める。止まった所ごとに、focus の印が見えることと、上の帯に隠れないことを確かめる。 */
export async function tabThrough(page: Page, label: string) {
  const stops: string[] = [];
  for (let step = 0; step < 60; step += 1) {
    await page.keyboard.press('Tab');
    const stop = await page.evaluate((bar) => {
      const node = document.activeElement as HTMLElement | null;
      if (!node || node === document.body) return null;
      if (node.dataset.tabSeen) return null;
      node.dataset.tabSeen = '1';
      const style = getComputedStyle(node);
      const box = node.getBoundingClientRect();
      const area = node.closest('header') ? 'header' : node.closest('footer') ? 'footer' : 'main';
      const name = node.getAttribute('aria-label') ?? node.textContent?.trim() ?? '';
      return {
        key: `${area}:${node.tagName.toLowerCase()}:${node.getAttribute('href') ?? node.getAttribute('name') ?? node.getAttribute('type') ?? ''}:${name.slice(0, 40)}`,
        outline: style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2,
        // 上の帯の下に隠れていない（帯の中の物は除く）。画面の中にある
        clear: area === 'header' || (box.top >= bar && box.bottom <= window.innerHeight),
      };
    }, BAR);
    if (!stop) break;
    expect(stop.outline, `${label} focus の印：${stop.key}`).toBe(true);
    expect(stop.clear, `${label} 帯に隠れない：${stop.key}`).toBe(true);
    stops.push(stop.key);
  }
  return stops;
}

const KINDS = ['HTML', 'CSS', 'JS', '絵', '書体', 'ほか'] as const;
type Kind = (typeof KINDS)[number];
function kindOf(type: string, url: string): Kind {
  if (type === 'document') return 'HTML';
  if (type === 'stylesheet') return 'CSS';
  if (type === 'script') return 'JS';
  if (type === 'image') return '絵';
  if (type === 'font' || /\.woff2?$/.test(url)) return '書体';
  return 'ほか';
}

/** ページを開き、スクロールしないで読んだ物を集める。大きさは、本文のバイトと、gzip で縮めたバイト（手元のサーバーは縮めないので、計算する）。 */
export async function firstViewLoad(page: Page, path: string) {
  const loaded: { kind: Kind; url: string; raw: number; gzip: number }[] = [];
  const pending: Promise<void>[] = [];
  page.on('response', (response) => {
    pending.push(
      (async () => {
        const body = await response.body().catch(() => null);
        if (!body) return;
        const url = new URL(response.url());
        loaded.push({ kind: kindOf(response.request().resourceType(), url.pathname), url: url.pathname, raw: body.length, gzip: gzipSync(body).length });
      })(),
    );
  });
  await page.goto(path, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await Promise.all(pending);
  return loaded;
}

export function landingChecks(hero: 'a' | 'b') {
  const HERO = hero.toUpperCase();

  test.describe(`LP（1段目は案 ${HERO}）`, () => {
    test.beforeEach(async ({ page }) => {
      await keepLocal(page);
      await signInOperator(page);
    });

    test('段の並び：題、3つの段、自由の1文、線、作られた物、いまの状態。主な動作は「作りはじめる」だけ', async ({ page }) => {
      for (const [path, make, text] of [
        ['/', '/make', copy.site.landing],
        ['/en', '/en/make', copyEn.site.landing],
      ] as const) {
        await page.goto(path);
        const landing = page.locator('[data-landing]');
        await expect(landing.locator('h1')).toHaveCount(1);
        await expect(landing.locator(':scope > section')).toHaveCount(6);
        expect(await landing.locator(':scope > section').evaluateAll((sections) => sections.map((section) => Object.keys((section as HTMLElement).dataset)[0]))).toEqual(['hero', 'steps', 'freedom', 'limits', 'made', 'status']);
        await expect(landing.locator('[data-hero]')).toHaveAttribute('data-hero', hero);
        await expect(landing.locator('[data-steps] h2')).toHaveText(text.steps.map((step) => step.title));
        await expect(landing.locator('[data-limits] ol > li p:last-child')).toHaveText(text.limits.items);
        await expect(landing.locator('[data-limits]')).toContainText(text.limits.rest);
        await expect(landing.locator('[data-status]')).toContainText(text.status.body);
        // 押す所は、上と下の「作りはじめる」だけ（棚が空のあいだ、「商品を見る」は出さない）
        const links = landing.getByRole('link');
        await expect(links).toHaveCount(2);
        for (const link of await links.all()) {
          await expect(link).toHaveAttribute('href', make);
          await expect(link).toContainText(text.start);
        }
        await expect(landing.locator('[data-shelf]')).toHaveCount(0);
        // 絵は、設計の絵だと近くに書く
        const pictures = landing.locator('img');
        await expect(pictures).toHaveCount(hero === 'b' ? 7 : 6);
        await expect(landing.locator('[data-made] img')).toHaveCount(4);
        await expect(landing.locator('[data-render-note]')).toHaveText(Array(hero === 'b' ? 4 : 3).fill(text.made.note));
        for (const picture of await pictures.all()) {
          expect((await picture.getAttribute('alt'))!.length).toBeGreaterThan(3);
          await expect(picture).toHaveAttribute('width', '1200');
          await expect(picture).toHaveAttribute('height', '832');
          expect(await picture.getAttribute('src')).toMatch(/^\/site\/[a-z0-9-]+-800\.webp$/);
        }
      }
    });

    if (hero === 'a') {
      test('案 A：題の下に、書きこむ所のように見える入口。押すと「作る」へ', async ({ page }) => {
        await page.goto('/');
        const entry = page.locator('[data-landing] [data-hero="a"] [data-entry]');
        await expect(entry).toContainText(copy.site.make.steps.want.title.join(''));
        await expect(entry).toContainText(copy.site.landing.start);
        await expect(page.locator('[data-hero] img')).toHaveCount(0);
        await entry.click();
        await expect(page).toHaveURL(/\/make$/);
        await expect(page.locator('[data-make]')).toBeVisible();
      });
    } else {
      test('案 B：題と、物の絵。絵は最初の画面の主役なので、先に読む', async ({ page }) => {
        await page.goto('/');
        const picture = page.locator('[data-landing] [data-hero="b"] img');
        await expect(picture).toHaveCount(1);
        await expect(picture).toHaveAttribute('loading', 'eager');
        await expect(picture).toHaveAttribute('fetchpriority', 'high');
        await expect(page.locator('[data-hero] [data-entry]')).toHaveCount(0);
        await page.locator('[data-hero]').getByRole('link', { name: copy.site.landing.start }).click();
        await expect(page).toHaveURL(/\/make$/);
      });
    }

    for (const { width, height } of WIDTHS) {
      test(`幅${width}：axe の重い違反が 0、横のはみ出しが 0（日本語と英語）`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        for (const path of ['/', '/en']) {
          await page.goto(path);
          await checkScreen(page, `LP ${HERO} ${width} ${path}`);
        }
      });

      test(`幅${width}：日本語の題に、1〜2字だけの行と「。」だけの行がない`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await page.goto('/');
        const headings = await titleLines(page);
        expect(headings.length).toBeGreaterThanOrEqual(8);
        for (const lines of headings) for (const line of lines) expect([...line].length, `${width}「${lines.join(' / ')}」`).toBeGreaterThanOrEqual(3);
      });

      test(`幅${width}：読み込みで画面が動かない（CLS が 0.1 未満）`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await watchCls(page);
        await page.goto('/', { waitUntil: 'networkidle' });
        await page.evaluate(() => document.fonts.ready);
        await scrollThrough(page);
        const cls = await readCls(page);
        console.log(`LP-CLS hero=${hero} width=${width} cls=${cls.toFixed(4)}`);
        expect(cls).toBeLessThan(0.1);
      });
    }

    for (const { width, height } of [WIDTHS[2], WIDTHS[0]]) {
      test(`幅${width}：最初の画面で読む物の大きさ。最初の画面の外の絵は、遅れて読む`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        const loaded = await firstViewLoad(page, '/');
        const sum = (kind: Kind, key: 'raw' | 'gzip') => loaded.filter((item) => item.kind === kind).reduce((total, item) => total + item[key], 0);
        const rows = KINDS.map((kind) => ({ kind, count: loaded.filter((item) => item.kind === kind).length, raw: sum(kind, 'raw'), gzip: sum(kind, 'gzip') }));
        const total = { raw: rows.reduce((all, row) => all + row.raw, 0), gzip: rows.reduce((all, row) => all + row.gzip, 0) };
        console.log(`LP-FIRST-VIEW hero=${hero} width=${width} ${rows.map((row) => `${row.kind}:${row.count}件 ${row.raw}B(gzip ${row.gzip}B)`).join(' | ')} | 合計:${total.raw}B(gzip ${total.gzip}B)`);
        const pictures = loaded.filter((item) => item.kind === '絵').map((item) => item.url);
        for (const url of pictures) console.log(`LP-FIRST-VIEW hero=${hero} width=${width} 絵 ${url}`);
        expect(rows.find((row) => row.kind === 'HTML')!.count).toBe(1);

        // 最初の画面の外の絵は、全部 loading="lazy"。先に読むのは、案 B の1段目の絵だけ
        const landing = page.locator('[data-landing]');
        const lazy = landing.locator('img[loading="lazy"]');
        await expect(lazy).toHaveCount(6);
        await expect(landing.locator('img:not([loading="lazy"])')).toHaveCount(hero === 'b' ? 1 : 0);
        if (hero === 'b') expect(pictures.filter((url) => url.includes('/site/macropad4-exploded-'))).toHaveLength(1);
        // ブラウザは、画面の少し先の絵までを先に読む（Chromium は 2500px ほど先まで）。それより下の絵は、まだ読んでいない。
        // いちばん下の絵（作られた物の最後）で確かめる。そこまで行くと読む
        const loadedNow = () => lazy.evaluateAll((images) => images.filter((image) => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0).length);
        expect(pictures.filter((url) => url.includes('/site/light3-lit-'))).toEqual([]);
        expect(pictures.filter((url) => url.includes('/site/lamp-'))).toEqual([]);
        expect(await loadedNow()).toBeLessThanOrEqual(4);
        const last = page.locator('[data-made] img').last();
        expect(await last.evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBe(0);
        await last.scrollIntoViewIfNeeded();
        await expect.poll(loadedNow).toBe(6);
      });
    }

    test('キーボードだけで、上の帯から下の帯までたどれる。focus の印が見え、上の帯に隠れない', async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto('/');
      // 運営への道は、載った後に足される
      await expect(page.locator('[data-ops-link]')).toBeVisible();
      const stops = await tabThrough(page, `LP ${HERO}`);
      const text = copy.site.landing;
      expect(stops.map((stop) => stop.split(':').slice(0, 3).join(':'))).toEqual([
        'header:a:/',
        'header:a:/make',
        'header:a:/products',
        'header:a:/en',
        'main:a:/make',
        'main:a:/make',
        'footer:a:/privacy',
        'footer:a:/about',
        'footer:a:/terms',
        'footer:a:/account',
        'footer:a:/admin',
      ]);
      expect(stops[4]).toContain(text.start);
    });

    test('動き：最初の画面は隠さない。下の段は、見えたときに opacity と transform だけで現れる', async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto('/');
      await expect(page.locator('[data-landing] [data-reveal="wait"]').first()).toBeAttached();
      // 1段目には、隠す仕掛けがない
      await expect(page.locator('[data-hero] [data-reveal]')).toHaveCount(0);
      expect(await page.locator('[data-hero]').evaluate((node) => getComputedStyle(node).opacity)).toBe('1');
      const waiting = page.locator('[data-status] [data-reveal]');
      await expect(waiting).toHaveAttribute('data-reveal', 'wait');
      expect(await waiting.evaluate((node) => getComputedStyle(node).opacity)).toBe('0');
      await page.locator('[data-status]').scrollIntoViewIfNeeded();
      await expect(waiting).toHaveAttribute('data-reveal', 'in');
      expect(await waiting.evaluate((node) => getComputedStyle(node).transitionProperty)).toBe('opacity, transform');
      await expect.poll(() => waiting.evaluate((node) => getComputedStyle(node).opacity)).toBe('1');
      // スクロールを奪わない：wheel や scroll を止める listener を持たず、scroll-snap も使わない
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollSnapType)).toBe('none');
    });

    test('動きを減らす設定：何も隠さず、動かさずに出す', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto('/', { waitUntil: 'networkidle' });
      await expect(page.locator('[data-landing] [data-reveal]').first()).toBeAttached();
      await expect(page.locator('[data-reveal="wait"]')).toHaveCount(0);
      expect(await page.locator('[data-reveal]').evaluateAll((nodes) => nodes.every((node) => getComputedStyle(node).opacity === '1' && getComputedStyle(node).transform === 'none'))).toBe(true);
      expect(await page.locator('[data-landing] a[href="/make"]').first().evaluate((node) => getComputedStyle(node).transitionDuration)).toBe('0s');
    });
  });
}
