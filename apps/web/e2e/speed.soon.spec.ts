// 新しいサイトの入口（LP）の速さ（DESIGN001）。SITE_MODE が "soon" のサーバーで、運営として開く。
// - 最初の画面で読む物の大きさ（スクロールしない。HTML、CSS、JS、絵、書体）。数は出力に出す
// - 最初の画面の外の絵は、遅れて読む
// - 読み込みで画面が動かない（CLS）

import { expect, test, type Page } from '@playwright/test';
import { gzipSync } from 'node:zlib';
import { keepLocal, signInOperator } from './soon-helpers';

test.beforeEach(async ({ page }) => {
  await keepLocal(page);
});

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
async function firstViewLoad(page: Page, path: string) {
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

for (const { width, height } of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  test(`幅${width}：LP の最初の画面で読む物の大きさ`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await signInOperator(page);
    const loaded = await firstViewLoad(page, '/');
    const sum = (kind: Kind, key: 'raw' | 'gzip') => loaded.filter((item) => item.kind === kind).reduce((total, item) => total + item[key], 0);
    const rows = KINDS.map((kind) => ({ kind, count: loaded.filter((item) => item.kind === kind).length, raw: sum(kind, 'raw'), gzip: sum(kind, 'gzip') }));
    const total = { raw: rows.reduce((all, row) => all + row.raw, 0), gzip: rows.reduce((all, row) => all + row.gzip, 0) };
    console.log(`LP-FIRST-VIEW width=${width} ${rows.map((row) => `${row.kind}:${row.count}件 ${row.raw}B(gzip ${row.gzip}B)`).join(' | ')} | 合計:${total.raw}B(gzip ${total.gzip}B)`);
    for (const item of loaded.filter((item) => item.kind === '絵')) console.log(`LP-FIRST-VIEW width=${width} 絵 ${item.url} ${item.raw}B`);
    expect(rows.find((row) => row.kind === 'HTML')!.count).toBe(1);
  });
}
