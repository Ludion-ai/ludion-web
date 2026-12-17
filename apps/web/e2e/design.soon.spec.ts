// 新しいサイトの見た目（DESIGN001、DESIGN002）。SITE_MODE が "soon" のサーバーで流す。
// 文の直し（SOON002 の中身）、土台、準備中のページ。入口（LP）、ハブ、骨組みは design.live.spec.ts

import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { copy } from '../src/copy';
import { copyEn } from '../src/copy.en';
import { BAR, BAR_TOP, WIDTHS, checkScreen, readCls, scrollThrough, tabThrough, titleLines, watchCls } from './design-landing';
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
    // 入口の3つの段（「作って、届ける。」）は DESIGN006 で外した。中の入口の文にも「工場」がない
    expect(JSON.stringify(copy.site.landing)).not.toMatch(/工場/);
    expect(JSON.stringify(copyEn.site.landing)).not.toMatch(/factory/i);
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

// ---------------------------------------------------------------- 土台

test.describe('土台：この回はライトだけ。動きの値', () => {
  const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');

  test('新しいサイトでは、端末のダークも、前のサイトで選んだダークも当てない（地は白、白い地の字は濃い、アドレスバーも白）', async ({ browser }) => {
    const context = await browser.newContext({ colorScheme: 'dark', baseURL: test.info().project.use.baseURL });
    await context.addInitScript(() => localStorage.setItem('ld-theme', 'dark'));
    const page = await context.newPage();
    await keepLocal(page);
    await page.goto('/');
    await expect(page.locator('[data-want]')).toBeVisible();
    const look = () =>
      page.evaluate(() => ({
        ground: getComputedStyle(document.body).backgroundColor,
        // 題は暗い舞台の上（白い字）。白い地の上の字は、段の題か、下の帯で見る
        title: getComputedStyle(document.querySelector('h1')!).color,
        ink: getComputedStyle(document.querySelector('main h2')!).color,
        scheme: getComputedStyle(document.documentElement).colorScheme,
        // 白は、短い書き方（#fff）でも同じ色
        bar: document.querySelector('meta[name="theme-color"]')!.getAttribute('content')!.replace(/^#fff$/, '#ffffff'),
      }));
    await expect.poll(look).toEqual({ ground: 'rgb(255, 255, 255)', title: 'rgb(245, 245, 247)', ink: 'rgb(17, 17, 20)', scheme: 'light', bar: '#ffffff' });
    // 中（入口）も同じ。ログインした人の / はハブへ移るので、入口は /welcome で見る
    await signInOperator(page);
    await page.goto('/welcome');
    await expect(page.locator('[data-landing]')).toBeVisible();
    await expect.poll(look).toEqual({ ground: 'rgb(255, 255, 255)', title: 'rgb(245, 245, 247)', ink: 'rgb(17, 17, 20)', scheme: 'light', bar: '#ffffff' });
    await context.close();
  });

  test('今までのサイト（open）は、今までどおりダークになる', async ({ browser }) => {
    const context = await browser.newContext({ colorScheme: 'dark' });
    const page = await context.newPage();
    await keepLocal(page);
    await page.goto(process.env.LD_TEST_OPEN_URL!);
    expect(await page.evaluate(() => document.documentElement.hasAttribute('data-site'))).toBe(false);
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(15, 15, 18)');
    await context.close();
  });

  test('ライトに戻す値は、@theme のライトの色と同じ（index.css）', () => {
    const colors = (block: string) => Object.fromEntries([...block.matchAll(/^\s*--color-(site-[a-z0-9-]+):\s*([^;]+);/gm)].map(([, name, value]) => [name, value.trim()]));
    const theme = colors(/@theme \{([\s\S]*?)\n\}/.exec(css)![1]);
    const light = colors(/:root\[data-site\]\[data-theme='dark'\] \{([\s\S]*?)\n\}/.exec(css)![1]);
    expect(Object.keys(theme).length).toBeGreaterThan(15);
    expect(light).toEqual(theme);
  });

  test('動かすのは opacity と transform だけ。動きを減らす設定の受けがある', () => {
    const site = css.slice(css.indexOf('新しいサイトの見た目（DESIGN001'));
    expect(site.length).toBeGreaterThan(500);
    const transitions = [...site.matchAll(/transition:\s*([^;]+);/g)].map(([, value]) => value.replace(/\s+/g, ' ').trim());
    expect(transitions.length).toBeGreaterThanOrEqual(2);
    for (const value of transitions) expect(value, value).toMatch(/^(none|(?:(?:opacity|transform) var\(--duration-(?:press|reveal)\) var\(--ease-site\)(?:, )?)+)$/);
    // 動かす値は transform だけ（暗い舞台の光は、始めと終わりの2つの形を持つ）
    const frames = [...site.matchAll(/@keyframes [a-z-]+ \{([\s\S]*?)\n\}/g)];
    expect(frames.length).toBeGreaterThanOrEqual(3);
    for (const [, body] of frames) expect([...new Set(body.match(/[a-z-]+(?=:)/g))]).toEqual(['transform']);
    // 受けは、押した手ごたえ、送っている間の回る印、暗い舞台の光の3つ（DESIGN006 で、段が見えたときに現れる動きと、その受けを外した）
    expect(site.match(/prefers-reduced-motion: reduce/g)!.length).toBeGreaterThanOrEqual(3);
    // スクロールで動かす物は、動きを減らさない設定のときだけ
    expect(site).toMatch(/@supports \(animation-timeline: scroll\(\)\) \{\s*@media \(prefers-reduced-motion: no-preference\)/);
    // ガラスは、ぼかせないブラウザと、透けを減らす設定で、濃い地に替わる
    expect(site.match(/prefers-reduced-transparency: reduce/g)!.length).toBeGreaterThanOrEqual(3);
    expect(site.match(/@supports not \(\(backdrop-filter: blur\(1px\)\)/g)!.length).toBeGreaterThanOrEqual(3);
  });
});

// ---------------------------------------------------------------- 準備中のページ

test.describe('準備中のページの見た目', () => {
  test('題、1文、欲しい物の欄、知らせ。絵は使わない。題は暗い舞台の上で、欄は白い紙', async ({ page }) => {
    for (const [path, text] of [
      ['/', copy.soon],
      ['/en', copyEn.soon],
    ] as const) {
      await page.goto(path);
      await expect(page.locator('h1')).toHaveText(text.title.map((phrase) => phrase.trimEnd()).join(path === '/en' ? ' ' : ''));
      await expect(page.locator('main p').first()).toHaveText(text.lead);
      await expect(page.locator('[data-want] h2')).toHaveText(text.want.heading);
      await expect(page.locator('[data-soon-notice]')).toContainText(text.notice);
      await expect(page.locator('main img')).toHaveCount(0);
      await expect(page.locator('[data-landing]')).toHaveCount(0);
      // 欄の下の、集めない物の1行は、そのまま
      await expect(page.locator('[data-want]')).toContainText(text.want.privacy);
      await expect(page.locator('[data-want-privacy]')).toHaveAttribute('data-want-privacy', 'plain');
    }
    expect(copy.soon.want.privacy).toBe('名前、メールアドレス、IP アドレスは集めません。');
    // 題のうしろは暗い舞台。上の帯は、その上に浮く。人の場所（ログイン、アバター）は、準備中のページには出さない
    await page.goto('/');
    expect(await page.locator('[data-soon-top]').evaluate((node) => getComputedStyle(node).backgroundColor)).toBe('rgb(11, 11, 15)');
    expect(await page.locator('[data-soon] > header').evaluate((node) => ({ top: Math.round(node.getBoundingClientRect().top), height: Math.round(node.getBoundingClientRect().height), position: getComputedStyle(node).position }))).toEqual({ top: BAR_TOP, height: BAR, position: 'sticky' });
    expect(await page.locator('[data-soon-top]').evaluate((node) => Math.round(node.getBoundingClientRect().top))).toBe(0);
    await expect(page.locator('[data-soon] > header').getByRole('link')).toHaveCount(2);
    expect(await page.locator('[data-want] > div').first().evaluate((node) => getComputedStyle(node).backgroundColor)).toBe('rgb(255, 255, 255)');
  });

  for (const { width, height } of WIDTHS) {
    test(`幅${width}：axe の重い違反が 0、横のはみ出しが 0（日本語と英語）。入力の字は 16px 以上`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      for (const path of ['/', '/en']) {
        await page.goto(path);
        await checkScreen(page, `準備中 ${width} ${path}`);
        // 「もう少し教える」を開いた形でも
        await page.locator('[data-want] button[aria-expanded]').click();
        await checkScreen(page, `準備中（開いた形） ${width} ${path}`);
        const sizes = await page.locator('[data-want] :is(textarea, input[type="text"])').evaluateAll((nodes) => nodes.map((node) => parseFloat(getComputedStyle(node).fontSize)));
        expect(sizes).toHaveLength(4);
        for (const size of sizes) expect(size).toBeGreaterThanOrEqual(16);
      }
    });

    test(`幅${width}：日本語の題に、1〜2字だけの行と「。」だけの行がない。読み込みで画面が動かない`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await watchCls(page);
      await page.goto('/', { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      for (const lines of await titleLines(page)) for (const line of lines) expect([...line].length, `${width}「${lines.join(' / ')}」`).toBeGreaterThanOrEqual(3);
      await scrollThrough(page);
      const cls = await readCls(page);
      console.log(`SOON-CLS width=${width} cls=${cls.toFixed(4)}`);
      expect(cls).toBeLessThan(0.1);
    });
  }

  test('キーボードだけで、上の帯から下の帯までたどれる', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    const stops = await tabThrough(page, '準備中');
    expect(stops.map((stop) => stop.split(':').slice(0, 3).join(':'))).toEqual([
      'header:a:/',
      'header:a:/en',
      'main:textarea:want',
      'main:input:price_yen',
      'main:button:button',
      'main:button:submit',
      'main:a:/privacy',
      'main:a:/account',
      'footer:a:/privacy',
      'footer:a:/about',
      'footer:a:/terms',
      'footer:a:/account',
    ]);
  });

  test('動きを減らす設定：暗い舞台の光も、押した手ごたえも動かない。動いている物が1つもない', async ({ page }) => {
    await page.goto('/');
    // ふだんは、光がゆっくり行き来する
    expect(await page.locator('[data-soon-top] > .aurora').evaluate((node) => getComputedStyle(node).animationName)).toBe('aurora-drift');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/', { waitUntil: 'networkidle' });
    expect(await page.locator('[data-soon-top] > .aurora').evaluate((node) => getComputedStyle(node).animationName)).toBe('none');
    expect(await page.locator('[data-want] button[type="submit"]').evaluate((node) => getComputedStyle(node).transitionDuration)).toBe('0s');
    expect(await page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === 'running').length)).toBe(0);
  });

  test('欄の形：送っている間、失敗、送った後', async ({ page }) => {
    await page.goto('/');
    const want = page.locator('[data-want]');
    const form = want.locator('form');
    const submit = want.locator('button[type="submit"]');
    const text = copy.soon.want;

    // 空のまま送ると、その場で誤りを出す（サーバーへは送らない）
    await submit.click();
    await expect(want.getByRole('alert')).toHaveText(text.errors.want);
    await expect(want.getByRole('alert').locator('svg')).toBeVisible();
    await expect(want.getByLabel(text.want)).toHaveAttribute('aria-invalid', 'true');

    // 送っている間：返事を止めておく。ボタンは押せず、回る印が出る
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    let answer = 500;
    await page.route('**/api/want', async (route) => {
      await held;
      await route.fulfill({ status: answer, contentType: 'application/json', body: '{}' });
    });
    await want.getByLabel(text.want).fill('見本：机の上の小さな明かり');
    await submit.click();
    await expect(submit).toBeDisabled();
    await expect(submit).toHaveText(text.sending);
    await expect(submit.locator('[data-busy]')).toBeVisible();
    await expect(form).toHaveAttribute('aria-busy', 'true');
    await expect(want.getByRole('alert')).toHaveText('');

    // 失敗：誤りを出し、書いた物は残る。もう一度送れる
    release();
    await expect(want.getByRole('alert')).toHaveText(text.errors.failed);
    await expect(submit).toBeEnabled();
    await expect(submit).toHaveText(text.submit);
    await expect(want.getByLabel(text.want)).toHaveValue('見本：机の上の小さな明かり');

    // 送った後：欄の代わりに、お礼
    answer = 201;
    await submit.click();
    await expect(want.getByRole('status')).toHaveText(text.thanks);
    await expect(want.locator('[data-sent] svg')).toBeVisible();
    await expect(form).toHaveCount(0);
  });
});
