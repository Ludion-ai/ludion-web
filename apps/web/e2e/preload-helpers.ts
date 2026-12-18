// LIGHT001：ブラウザは、今のページの形（open、soon、inside）と言語の JS だけを読む。先に読み始める一覧も、その分だけ。
// 後から読むファイルの名前は src/arrive/ の名前（site-soon、words-ja など）。日本語の文字の本体は copy。
import { expect, type Page } from '@playwright/test';

/**
 * HTML の頭の、後から読むファイルの一覧（worker/ssr.ts の laterLoads）。CSS が届いた後に読み始める台本の中にある。
 * 台本は入口の JS より前にある（module の台本は書いた順に動くため）。印の付いた <link> は残っていない。
 */
export function laterFilesOf(html: string): string[] {
  expect(html).not.toMatch(/data-ld-load="/);
  const found = /<script type="module">for\(const h of (\[[^\]]*\])\)/.exec(html);
  expect(found, '後から読むファイルの台本').not.toBeNull();
  expect(found!.index).toBeLessThan(html.indexOf('<script type="module" crossorigin src="/assets/index-'));
  return (JSON.parse(found![1]) as string[]).map((file) => file.replace(/^\/assets\//, ''));
}

/**
 * ページを開いて、読んだ JS のファイルの名前と、console のエラーと pageerror を集める。
 * load の時に React が載り始めていたか（reactAtLoad）も見る。前と同じく、load の直後に押したり書いたりしても届くように。
 * 遅いスマホの形（CPU 4 倍遅く、回線は Lighthouse の mobile の値）で開く。速い PC では、React が load の後になる順でも、間に合ってしまうことがあるため。
 */
export async function openCounting(page: Page, path: string) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1638.4 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.addInitScript(() => {
    addEventListener('load', () => {
      document.documentElement.dataset.reactAtLoad = String(Object.keys(document.getElementById('root') ?? {}).some((key) => key.startsWith('__reactContainer')));
    });
  });
  const scripts: string[] = [];
  const errors: string[] = [];
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.endsWith('.js')) scripts.push(pathname.replace(/^\/assets\//, ''));
  });
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  const response = await page.goto(path, { waitUntil: 'networkidle' });
  const reactAtLoad = (await page.locator('html').getAttribute('data-react-at-load')) === 'true';
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  return { html: await response!.text(), scripts, errors, reactAtLoad };
}

/** 読んだファイルの名前のうち、その名前で始まる物（ビルドの名前は「元の名前-ハッシュ.js」） */
export const loadedFrom = (scripts: string[], name: string) => scripts.filter((file) => file.startsWith(`${name}-`));

/** React が #root に載ったか（hydrateRoot が入れ物に印を付ける） */
export const hydrated = (page: Page) =>
  page.waitForFunction(() => Object.keys(document.getElementById('root') ?? {}).some((key) => key.startsWith('__reactContainer')));
