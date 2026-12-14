// 新しいサイトの見た目の確かめで、共通に使う道具（DESIGN001、DESIGN002）。
// 準備中のページは design.soon.spec.ts、入口（LP）とハブは design.live.spec.ts。

import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import { gzipSync } from 'node:zlib';

export const WIDTHS = [
  { width: 390, height: 844 },
  { width: 820, height: 1180 },
  { width: 1440, height: 900 },
] as const;

/** 上の帯の高さ（SPEC.md 2 の spacing-bar）。 */
export const BAR = 56;
/** 上の帯は、画面の上から 12px 空けて浮く（SPEC.md 20 の「骨組み」）。帯の下の端は 68px。 */
export const BAR_TOP = 12;
export const BAR_BOTTOM = BAR_TOP + BAR;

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
      // 書く欄（Composer）の入力は、印を欄の全体に出す
      const ringed = node.tagName === 'INPUT' && node.closest('[data-composer]') ? (node.closest('[data-composer]') as HTMLElement) : node;
      const style = getComputedStyle(ringed);
      const box = node.getBoundingClientRect();
      const area = node.closest('header') ? 'header' : node.closest('footer') ? 'footer' : 'main';
      const name = node.getAttribute('aria-label') ?? node.textContent?.trim() ?? '';
      return {
        key: `${area}:${node.tagName.toLowerCase()}:${node.getAttribute('href') ?? node.getAttribute('name') ?? node.getAttribute('type') ?? ''}:${name.slice(0, 40)}`,
        outline: style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2,
        // 上の帯の下に隠れていない（帯の中の物は除く）。画面の中にある
        clear: area === 'header' || (box.top >= bar && box.bottom <= window.innerHeight),
      };
    }, BAR_BOTTOM);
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
