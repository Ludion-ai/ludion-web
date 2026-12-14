// 新しいサイトの見た目（DESIGN002）。全員に出す形（SITE_MODE が "live"）のサーバーで流す。
// 骨組み（上の帯）、入口（LP）、ハブ。準備中のページは design.soon.spec.ts。道と持ち主は hub.live.spec.ts

import { expect, test, type Page } from '@playwright/test';
import { SOON_PEOPLE } from '../scripts/soon-fixture.mjs';
import { copy } from '../src/copy';
import { copyEn } from '../src/copy.en';
import { MADE } from '../src/made';
import { BAR, BAR_TOP, WIDTHS, checkScreen, readCls, scrollThrough, tabThrough, titleLines, watchCls } from './design-landing';
import { keepLocal, loginAs, signInAs } from './soon-helpers';
import { Visitor, ownOrigin } from './visitor';

test.beforeEach(async ({ page }) => {
  await keepLocal(page);
});

/** ハブに出す見本：その人の頼んだ物を、ちょうどこの3つにする（進み具合は、1つ目が最初のまま、あとは運営が変えた形）。 */
const SAMPLE = ['見本：机の端に付く、小さな明かり。', '見本：植木の土が乾いたら、光って知らせる札。', '見本：キーが4つの、左手用のキーボード。'];
async function prepareWants(login: string) {
  const person = new Visitor();
  await loginAs(person, login);
  const own = async () => ((await (await person.fetch('/api/account/wants')).json()) as { wants: { id: string; want: string }[] }).wants;
  for (const { id } of await own()) expect((await person.fetch(`/api/account/wants/${id}`, { method: 'DELETE', headers: { Origin: ownOrigin() } })).status).toBe(204);
  for (const [index, want] of SAMPLE.entries()) {
    const sent = await person.fetch('/api/want', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: ownOrigin(), 'CF-Connecting-IP': `198.51.100.${10 + index}` }, body: JSON.stringify({ want }) });
    expect([201, 429]).toContain(sent.status);
  }
  const operator = new Visitor();
  await loginAs(operator, SOON_PEOPLE.operator.login);
  const wants = await own();
  expect(wants.length).toBe(SAMPLE.length);
  expect((await operator.post(`/api/review/wants/${wants[1].id}/status`, { status: 'read' })).status).toBe(200);
  expect((await operator.post(`/api/review/wants/${wants[2].id}/status`, { status: 'designing' })).status).toBe(200);
}

const barBox = (page: Page) =>
  page.locator('[data-soon] > header').evaluate((node) => ({ top: Math.round(node.getBoundingClientRect().top), height: Math.round(node.getBoundingClientRect().height), position: getComputedStyle(node).position }));

// ---------------------------------------------------------------- 骨組み
test.describe('骨組み：上の帯（浮いたガラスのカプセル）と下の帯', () => {
  test.beforeAll(() => prepareWants(SOON_PEOPLE.member.login));

  for (const { width, height } of WIDTHS) {
    test(`幅${width}：上の帯は1行に収まり、スクロールしても上に残る。押す所は 44px 以上。人の場所は、読み込みで動かない`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      for (const signedIn of [false, true]) {
        if (signedIn) await signInAs(page, SOON_PEOPLE.member.login);
        for (const path of ['/', '/en', '/make']) {
          const label = `${width} ${path} ${signedIn ? 'ログインした人' : 'ログインしていない人'}`;
          await watchCls(page);
          await page.goto(path, { waitUntil: 'networkidle' });
          const header = page.locator('[data-soon] > header');
          expect(await barBox(page), label).toEqual({ top: BAR_TOP, height: BAR, position: 'sticky' });
          // ログインしていない人：「Ludion」、作る、作られた物（768px 以上）、商品、言語、人の場所。
          // ログインした人：「Ludion」、言語、人の場所（道は、ログインした人の帯に出る。DESIGN003）
          const links = header.getByRole('link');
          await expect(links, label).toHaveCount(signedIn ? 3 : width >= 768 ? 6 : 5);
          const boxes = await links.evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect()).map((rect) => ({ middle: Math.round(rect.top + rect.height / 2), height: rect.height, left: rect.left, right: rect.right })));
          expect(new Set(boxes.map((item) => item.middle)).size, label).toBe(1);
          for (const item of boxes.slice(1)) expect(item.height, label).toBeGreaterThanOrEqual(44);
          // 帯の中に収まり、重ならない
          const bar = await header.locator('[data-bar]').evaluate((node) => ({ left: node.getBoundingClientRect().left, right: node.getBoundingClientRect().right, width: node.getBoundingClientRect().width }));
          expect(bar.width, label).toBeLessThanOrEqual(1120);
          for (const [index, item] of boxes.entries()) {
            expect(item.left, label).toBeGreaterThanOrEqual(bar.left);
            expect(item.right, label).toBeLessThanOrEqual(bar.right);
            if (index > 0) expect(item.left, label).toBeGreaterThanOrEqual(boxes[index - 1].right);
          }
          // 人の場所は、先に幅を取る
          expect(await header.locator('[data-account-slot]').evaluate((node) => node.getBoundingClientRect().width), label).toBe(88);
          await expect(header.locator('[data-account-slot]').getByRole('link'), label).toHaveAttribute('href', signedIn ? /\/account$/ : /\/login\?next=/);
          // ガラス：濃い地が少し透けて、うしろがぼける。字は白
          const look = await header.locator('[data-bar]').evaluate((node) => ({ blur: ((style) => { const lens = style.backdropFilter; style.backdropFilter = ''; const base = getComputedStyle(node).backdropFilter; style.backdropFilter = lens; return base; })((node as HTMLElement).style), ground: getComputedStyle(node).backgroundColor, ink: getComputedStyle(node.querySelector('a')!).color }));
          expect(look.blur, label).toContain('blur(20px)');
          expect(look.ground, label).toBe('rgba(18, 18, 24, 0.82)');
          expect(look.ink, label).toBe('rgb(245, 245, 247)');
          await page.evaluate(() => window.scrollTo(0, 1200));
          expect(await barBox(page), label).toEqual({ top: BAR_TOP, height: BAR, position: 'sticky' });
          expect(await readCls(page), label).toBeLessThan(0.1);
          // 下の帯のリンクも 44px 以上
          const footer = await page.getByRole('contentinfo').getByRole('link').evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().height));
          expect(footer.length, label).toBeGreaterThanOrEqual(4);
          for (const size of footer) expect(size, label).toBeGreaterThanOrEqual(44);
        }
      }
    });
  }

  test('段を地の色で分けるページは、最初の段が上の帯のうしろまで上がる。ほかのページは、帯の下から始まる', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    expect(await page.locator('[data-hero]').evaluate((node) => ({ top: Math.round(node.getBoundingClientRect().top), ground: getComputedStyle(node).backgroundColor }))).toEqual({ top: 0, ground: 'rgb(11, 11, 15)' });
    await page.goto('/make');
    expect(await page.locator('main').evaluate((node) => Math.round(node.getBoundingClientRect().top))).toBe(BAR_TOP + BAR);
  });
});

// ---------------------------------------------------------------- 入口（LP）
test.describe('入口（LP）', () => {
  test('段の並び：暗い舞台、3つの段、自由の1文、線、作られた物、いまの状態。主な動作は、書く欄だけ', async ({ page }) => {
    for (const [path, make, text] of [
      ['/', '/make', copy.site.landing],
      ['/en', '/en/make', copyEn.site.landing],
    ] as const) {
      await page.goto(path);
      const landing = page.locator('[data-landing]');
      await expect(landing.locator('h1')).toHaveCount(1);
      await expect(landing.locator(':scope > section')).toHaveCount(6);
      expect(await landing.locator(':scope > section').evaluateAll((sections) => sections.map((section) => Object.keys((section as HTMLElement).dataset)[0]))).toEqual(['hero', 'steps', 'freedom', 'limits', 'made', 'status']);
      // 地は3つ：暗い舞台、設計の面、白（地のない段は、白い body が見える）
      expect(await landing.locator(':scope > section').evaluateAll((sections) => sections.map((section) => getComputedStyle(section).backgroundColor))).toEqual([
        'rgb(11, 11, 15)',
        'rgb(201, 199, 195)',
        'rgb(11, 11, 15)',
        'rgba(0, 0, 0, 0)',
        'rgb(201, 199, 195)',
        'rgb(11, 11, 15)',
      ]);
      await expect(landing.locator('[data-steps] h2')).toHaveText(text.steps.map((step) => step.title));
      await expect(landing.locator('[data-limits] ol > li')).toHaveText(text.limits.items.map((item, index) => `${index + 1}${item}`));
      await expect(landing.locator('[data-limits]')).toContainText(text.limits.rest);
      await expect(landing.locator('[data-status]')).toContainText(text.status.body);
      // 押す所は、上と下の書く欄だけ（棚が空のあいだ、「商品を見る」は出さない）
      await expect(landing.getByRole('link')).toHaveCount(0);
      const composers = landing.locator('[data-composer]');
      await expect(composers).toHaveCount(2);
      for (const composer of await composers.all()) {
        await expect(composer).toHaveAttribute('action', make);
        await expect(composer.getByRole('textbox', { name: text.composer.label })).toHaveAttribute('placeholder', text.composer.placeholder);
        await expect(composer.getByRole('button', { name: text.start })).toBeVisible();
      }
      await expect(landing.locator('[data-shelf]')).toHaveCount(0);
      // 絵は、設計の絵だと近くに書く
      const pictures = landing.locator('img');
      await expect(pictures).toHaveCount(7);
      await expect(landing.locator('[data-made] img')).toHaveCount(4);
      await expect(landing.locator('[data-render-note]')).toHaveText(Array(4).fill(text.made.note));
      for (const picture of await pictures.all()) {
        expect((await picture.getAttribute('alt'))!.length).toBeGreaterThan(3);
        await expect(picture).toHaveAttribute('width', '1200');
        await expect(picture).toHaveAttribute('height', '832');
        expect(await picture.getAttribute('src')).toMatch(/^\/site\/[a-z0-9-]+-800\.webp$/);
      }
    }
  });

  test('書く欄：ガラスの面。字は 16px 以上。空のまま送っても「作る」へ行く', async ({ page }) => {
    await page.goto('/');
    const composer = page.locator('[data-hero] [data-composer]');
    const look = await composer.evaluate((node) => ({ blur: ((style) => { const lens = style.backdropFilter; style.backdropFilter = ''; const base = getComputedStyle(node).backdropFilter; style.backdropFilter = lens; return base; })((node as HTMLElement).style), ground: getComputedStyle(node).backgroundColor, size: parseFloat(getComputedStyle(node.querySelector('input')!).fontSize), button: node.querySelector('button')!.getBoundingClientRect().width }));
    expect(look.blur).toContain('blur(24px)');
    expect(look.blur).toContain('saturate(1.8)');
    expect(look.ground).toBe('rgba(255, 255, 255, 0.1)');
    expect(look.size).toBeGreaterThanOrEqual(16);
    expect(look.button).toBeGreaterThanOrEqual(44);
    await composer.getByRole('button', { name: copy.site.landing.start }).click();
    await expect(page).toHaveURL(/\/make$/);
    await expect(page.locator('[data-make] textarea[name="want"]')).toHaveValue('');
  });

  test('絵：最初の絵だけ先に読む。ほかは遅れて読む。ふちを面に溶かす絵と、写真として置く絵', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    const landing = page.locator('[data-landing]');
    const first = landing.locator('[data-hero] img');
    await expect(first).toHaveAttribute('loading', 'eager');
    await expect(first).toHaveAttribute('fetchpriority', 'high');
    expect(await first.getAttribute('src')).toContain('/site/light3-lit-');
    await expect(landing.locator('img[loading="lazy"]')).toHaveCount(6);
    await expect(landing.locator('img:not([loading="lazy"])')).toHaveCount(1);
    // 暗い舞台の絵は、暗い地より明るい所だけを重ねる
    expect(await landing.locator('[data-hero] [data-float]').evaluate((node) => getComputedStyle(node).mixBlendMode)).toBe('lighten');
    const looks = await landing.locator('img').evaluateAll((images) => images.map((image) => ({ name: /\/site\/(.+)-800\.webp/.exec(image.getAttribute('src')!)![1], melted: getComputedStyle(image).maskImage !== 'none', radius: getComputedStyle(image).borderRadius })));
    expect(looks.filter((item) => item.melted).map((item) => item.name)).toEqual(['light3-lit', 'board', 'macropad4-exploded', 'macropad4', 'knob']);
    expect(looks.filter((item) => !item.melted)).toEqual([
      { name: 'lamp', melted: false, radius: '28px' },
      { name: 'assembly', melted: false, radius: '28px' },
    ]);
  });

  for (const { width, height } of WIDTHS) {
    test(`幅${width}：axe の重い違反が 0、横のはみ出しが 0（日本語と英語）`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      for (const path of ['/', '/en']) {
        await page.goto(path);
        await checkScreen(page, `入口 ${width} ${path}`);
      }
    });

    test(`幅${width}：日本語の題に、1〜2字だけの行と「。」だけの行がない。読み込みで画面が動かない（CLS が 0.1 未満）`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await watchCls(page);
      await page.goto('/', { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      const headings = await titleLines(page);
      expect(headings.length).toBeGreaterThanOrEqual(8);
      for (const lines of headings) for (const line of lines) expect([...line].length, `${width}「${lines.join(' / ')}」`).toBeGreaterThanOrEqual(3);
      await scrollThrough(page);
      const cls = await readCls(page);
      console.log(`LP-CLS width=${width} cls=${cls.toFixed(4)}`);
      expect(cls).toBeLessThan(0.1);
    });
  }

  test('キーボードだけで、上の帯から下の帯までたどれる。focus の印が見え、上の帯に隠れない', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'networkidle' });
    const stops = await tabThrough(page, '入口');
    expect(stops.map((stop) => stop.split(':').slice(0, 3).join(':'))).toEqual([
      'header:a:/',
      'header:a:/make',
      'header:a:/made',
      'header:a:/products',
      'header:a:/en',
      'header:a:/login?next=%2Fhome',
      'main:input:text',
      'main:button:submit',
      'main:input:text',
      'main:button:submit',
      'footer:a:/privacy',
      'footer:a:/about',
      'footer:a:/terms',
      'footer:a:/account',
    ]);
    expect(stops[7]).toContain(copy.site.landing.start);
  });

  test('動き：最初の画面は隠さない。下の段は、見えたときに現れる。暗い舞台の光は、ゆっくり動く', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(page.locator('[data-landing] [data-reveal="wait"]').first()).toBeAttached();
    // 1段目には、隠す仕掛けがない
    await expect(page.locator('[data-hero] [data-reveal]')).toHaveCount(0);
    expect(await page.locator('[data-hero]').evaluate((node) => getComputedStyle(node).opacity)).toBe('1');
    const waiting = page.locator('[data-status] [data-reveal]');
    await expect(waiting).toHaveAttribute('data-reveal', 'wait');
    expect(await waiting.evaluate((node) => getComputedStyle(node).opacity)).toBe('0');
    // 光：28秒かけて行き来する。押せない飾りで、読み上げに出ない
    const glow = await page.locator('[data-hero] > .aurora').evaluate((node) => ({ name: getComputedStyle(node).animationName, time: getComputedStyle(node).animationDuration, hidden: node.getAttribute('aria-hidden'), events: getComputedStyle(node).pointerEvents }));
    expect(glow).toEqual({ name: 'aurora-drift', time: '28s', hidden: 'true', events: 'none' });
    await page.locator('[data-status]').scrollIntoViewIfNeeded();
    await expect(waiting).toHaveAttribute('data-reveal', 'in');
    expect(await waiting.evaluate((node) => getComputedStyle(node).transitionProperty)).toBe('opacity, transform');
    await expect.poll(() => waiting.evaluate((node) => getComputedStyle(node).opacity)).toBe('1');
    // スクロールを奪わない：scroll-snap を使わない
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollSnapType)).toBe('none');
  });

  test('動きを減らす設定：何も隠さず、何も動かさない（光も、最初の絵も、押した手ごたえも）', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const path of ['/', '/home']) {
      if (path === '/home') await signInAs(page, SOON_PEOPLE.member.login);
      await page.goto(path, { waitUntil: 'networkidle' });
      // 見えたときに現れる物は、入口にだけある（ハブは、最初から中身を出す形。DESIGN004）
      if (path === '/') await expect(page.locator('main [data-reveal]').first()).toBeAttached();
      await expect(page.locator('[data-reveal="wait"]')).toHaveCount(0);
      expect(await page.locator('[data-reveal]').evaluateAll((nodes) => nodes.every((node) => getComputedStyle(node).opacity === '1' && getComputedStyle(node).transform === 'none')), path).toBe(true);
      expect(await page.locator('.aurora').evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).animationName)), path).toEqual(Array(path === '/' ? 3 : 1).fill('none'));
      expect(await page.locator('[data-float]').evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).animationName)), path).toEqual(path === '/' ? ['none'] : []);
      expect(await page.locator('[data-composer] button').first().evaluate((node) => getComputedStyle(node).transitionDuration), path).toBe('0s');
      // 動いている物が1つもない
      await page.evaluate(() => window.scrollTo(0, 600));
      expect(await page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === 'running').length), path).toBe(0);
    }
  });
});

// ---------------------------------------------------------------- ハブ
test.describe('ハブ（ログインした人の場所）', () => {
  test.beforeAll(() => prepareWants(SOON_PEOPLE.member.login));
  test.beforeEach(async ({ page }) => {
    await signInAs(page, SOON_PEOPLE.member.login);
  });

  test('並び：あいさつと書く欄、頼んだ物、起きたこと、作られた物、入口への道。作り話の数や日は出さない', async ({ page }) => {
    for (const [path, text, site] of [
      ['/home', copy.site.hub, copy.site],
      ['/en/home', copyEn.site.hub, copyEn.site],
    ] as const) {
      await page.goto(path);
      const hub = page.locator('[data-hub]');
      await expect(hub.locator('h1')).toHaveCount(1);
      await expect(hub.locator('[data-hello]')).toHaveText(text.hello(SOON_PEOPLE.member.handle));
      await expect(hub.locator('[data-hub-top] [data-composer]')).toHaveCount(1);
      await expect(hub.locator('[data-wants] h2')).toHaveText(text.wants.title);
      // 新しい順。進み具合は、運営が置いた値のまま
      const items = hub.locator('[data-want-item]');
      await expect(items).toHaveCount(3);
      await expect(items.locator('[data-want-text]')).toHaveText([...SAMPLE].reverse());
      // 行の全部が、その1件への入口（取り消しは、1件のページでする。DESIGN004）
      expect(await items.locator('[data-want-open]').evaluateAll((links) => links.every((link) => /\/requests\/[0-9a-f]{32}$/.test(link.getAttribute('href') ?? '')))).toBe(true);
      await expect(items.getByRole('button')).toHaveCount(0);
      expect(await items.locator('[data-want-status]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-want-status')))).toEqual(['received', 'read', 'designing']);
      await expect(items.nth(2).getByRole('img')).toHaveAttribute('aria-label', new RegExp(`${text.wants.status.designing}.*3 / 5`));
      await expect(items.nth(2).locator('[data-want-status]')).toContainText(text.wants.status.designing);
      // まだない工程を、あるように見せない：いまは聞いているだけだと書く
      await expect(hub.locator('[data-hub-feed]')).toContainText(site.landing.status.body);
      await expect(hub.locator('[data-made] img')).toHaveCount(4);
      await expect(hub.getByRole('link', { name: text.welcome })).toHaveAttribute('href', path.replace('home', 'welcome'));
    }
  });

  for (const { width, height } of WIDTHS) {
    test(`幅${width}：axe の重い違反が 0、横のはみ出しが 0（日本語と英語）`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      for (const path of ['/home', '/en/home']) {
        await page.goto(path);
        await expect(page.locator('[data-want-item]')).toHaveCount(3);
        await expect(page.locator('[data-event]').first()).toBeVisible();
        // 取り消しをたずねる形は、1件のページにある（third.live.spec.ts の「新しい画面の検査」が見る）
        await checkScreen(page, `ハブ ${width} ${path}`);
      }
    });

    test(`幅${width}：読み込みで画面が動かない（CLS が 0.1 未満）。日本語の題に、1〜2字だけの行がない`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await watchCls(page);
      await page.goto('/home', { waitUntil: 'networkidle' });
      await expect(page.locator('[data-want-item]')).toHaveCount(3);
      await page.evaluate(() => document.fonts.ready);
      for (const lines of await titleLines(page)) for (const line of lines) expect([...line].length, `${width}「${lines.join(' / ')}」`).toBeGreaterThanOrEqual(3);
      await scrollThrough(page);
      const cls = await readCls(page);
      console.log(`HUB-CLS width=${width} cls=${cls.toFixed(4)}`);
      expect(cls).toBeLessThan(0.1);
    });
  }

  test('キーボードだけで、上の帯から下の帯までたどれる。focus の印が見え、上の帯に隠れない', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/home', { waitUntil: 'networkidle' });
    await expect(page.locator('[data-want-item]')).toHaveCount(3);
    const events = await page.locator('[data-event]').count();
    expect(events).toBeGreaterThanOrEqual(3);
    await expect(page.locator('[data-shelf]')).toHaveCount(0);
    const request = expect.stringMatching(/^main:a:\/requests\/[0-9a-f]{32}$/);
    const stops = await tabThrough(page, 'ハブ');
    expect(stops.map((stop) => stop.split(':').slice(0, 3).join(':'))).toEqual([
      'header:a:/',
      'header:a:/en/home',
      'header:a:/account',
      // ログインした人の帯（DESIGN003。上の帯の道は、ここへ移った）
      'main:a:/home',
      'main:a:/requests',
      'main:a:/make',
      'main:a:/made',
      'main:a:/products',
      'main:input:text',
      'main:button:submit',
      // 頼んだ物：「すべて見る」と、1件ごとに、その1件への道（取り消しは、1件のページでする。DESIGN004）
      'main:a:/requests',
      request,
      request,
      request,
      // いちばん新しい物：題と「中身を見る」
      request,
      request,
      // 起きたこと：1つごとに、その1件への道
      ...Array<unknown>(events).fill(request),
      // 作られた物：「すべて見る」と、4つの物
      'main:a:/made',
      ...MADE.map((item) => `main:a:/made/${item.slug}`),
      'main:a:/welcome',
      'footer:a:/privacy',
      'footer:a:/about',
      'footer:a:/terms',
      'footer:a:/account',
    ]);
  });

  test('頼んだ物を読めなかったときは、そう言う。まだないときは、その文', async ({ page }) => {
    await page.route('**/api/account/wants', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }));
    await page.goto('/home');
    await expect(page.locator('[data-wants]').getByRole('alert')).toHaveText(copy.site.hub.wants.failed);
    await page.unroute('**/api/account/wants');
    await page.route('**/api/account/wants', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"wants":[]}' }));
    await page.goto('/home');
    await expect(page.locator('[data-wants-empty]')).toHaveText(copy.site.hub.wants.empty);
    await expect(page.locator('[data-wants]')).toHaveAttribute('aria-busy', 'false');
  });
});
