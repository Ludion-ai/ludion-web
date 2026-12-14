// DESIGN002 の画面のスクリーンショットの中身。入口（LP）とハブは live、準備中のページは soon のサーバーで流す。
// 名前は design002-<画面>-<言語>-<幅>[-top].png。-top は最初の画面、なしは全体。

import { expect, type Page } from '@playwright/test';
import { join } from 'node:path';

export const SHOTS_DIR = process.env.LD_SHOTS_DIR;

export const SIZES = [
  { width: 390, height: 844 },
  { width: 820, height: 1180 },
  { width: 1440, height: 900 },
] as const;
export const LANGS = [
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
    // 絵を描ける形にしておく（decoding="async" の絵が、撮る瞬間に白く抜けないように）
    await Promise.all([...document.images].map((image) => image.decode().catch(() => null)));
    window.scrollTo(0, 0);
    await new Promise((resolve) => setTimeout(resolve, 300));
  });
}

export async function shoot(page: Page, name: string, full: boolean, task = 'design002') {
  await page.evaluate(() => document.fonts.ready);
  await expect.poll(() => page.evaluate(() => [...document.images].filter((image) => image.loading !== 'lazy').every((image) => image.complete))).toBe(true);
  if (full) await settle(page);
  await page.screenshot({ path: join(SHOTS_DIR!, `${task}-${name}.png`), fullPage: full });
}
