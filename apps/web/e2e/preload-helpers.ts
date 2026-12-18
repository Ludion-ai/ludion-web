// LIGHT001：ブラウザは、今のページの形（open、soon、inside）と言語の JS だけを読む。先に読み始める一覧も、その分だけ。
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
 */
export async function openCounting(page: Page, path: string) {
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
  return { html: await response!.text(), scripts, errors, reactAtLoad };
}

/** 読んだファイルの名前のうち、その名前で始まる物（ビルドの名前は「元の名前-ハッシュ.js」） */
export const loadedFrom = (scripts: string[], name: string) => scripts.filter((file) => file.startsWith(`${name}-`));

/** React が #root に載ったか（hydrateRoot が入れ物に印を付ける） */
export const hydrated = (page: Page) =>
  page.waitForFunction(() => Object.keys(document.getElementById('root') ?? {}).some((key) => key.startsWith('__reactContainer')));
