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
/** PC でログインした人の、作業の形のページの左の列（DESIGN005）。 */
const railBox = (page: Page) =>
  page.locator('[data-rail]').evaluate((node) => {
    const box = node.getBoundingClientRect();
    return { left: Math.round(box.left), top: Math.round(box.top), width: Math.round(box.width), height: Math.round(box.height), position: getComputedStyle(node).position };
  });
/** 色を、canvas に塗って [r, g, b, a(0〜255)] で読む（color-mix の書き方の違いに左右されない）。 */
const paintOf = (page: Page, color: string) =>
  page.evaluate((value) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext('2d')!;
    context.fillStyle = value;
    context.fillRect(0, 0, 1, 1);
    return [...context.getImageData(0, 0, 1, 1).data];
  }, color);

// ---------------------------------------------------------------- 骨組み
// DESIGN005：入口の形（入口。浮いたガラスのカプセル）と、作業の形（中のページ。画面の幅の薄い帯。PC でログインした人は、上の帯の代わりに左の列）
test.describe('骨組み：上の帯（入口はガラスのカプセル、中のページは薄い帯）、PC の左の列、下の帯', () => {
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
          // ログインした人の / は、ハブ（作業の形）へ移る
          const bands = !signedIn && path !== '/make';
          await expect(page.locator('[data-soon]'), label).toHaveAttribute('data-shell', bands ? 'bands' : 'work');
          const header = page.locator('[data-soon] > header');
          if (signedIn && width >= 1024) {
            // PC でログインした人：上の帯は出さない。左の列（幅 248px、高さいっぱい）が同じ役をし、スクロールしても残る
            await expect(header, label).toBeHidden();
            expect(await railBox(page), label).toEqual({ left: 0, top: 0, width: 248, height, position: 'fixed' });
            expect(await page.locator('main').evaluate((node) => Math.round(node.getBoundingClientRect().left)), label).toBe(248);
            const rail = page.locator('[data-rail]').getByRole('link');
            // 「Ludion」、5つの場所、頼んだ物の3件、言語、本人
            await expect(rail, label).toHaveCount(11);
            for (const size of await rail.evaluateAll((nodes) => nodes.slice(1).map((node) => node.getBoundingClientRect().height))) expect(size, label).toBeGreaterThanOrEqual(44);
            await expect(page.locator('[data-rail] a[href$="/account"]'), label).toBeVisible();
            await page.evaluate(() => window.scrollTo(0, 1200));
            expect(await railBox(page), label).toEqual({ left: 0, top: 0, width: 248, height, position: 'fixed' });
          } else {
            expect(await barBox(page), label).toEqual({ top: bands ? BAR_TOP : 0, height: BAR, position: 'sticky' });
            // ログインしていない人：「Ludion」、言語、人の場所。1024px 以上は、その間に、作る、作られた物、商品（1023px 以下は、ボタンから開く）
            // ログインした人（モバイル）：「Ludion」、言語、人の場所（道は、下の帯にある。DESIGN003）
            const links = header.getByRole('link');
            await expect(links, label).toHaveCount(!signedIn && width >= 1024 ? 6 : 3);
            const menu = header.getByRole('button', { name: (path === '/en' ? copyEn : copy).site.nav.label });
            await expect(menu, label).toHaveCount(!signedIn && width < 1024 ? 1 : 0);
            const boxes = await header.locator('a:visible, button:visible').evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect()).map((rect) => ({ middle: Math.round(rect.top + rect.height / 2), height: rect.height, left: rect.left, right: rect.right })));
            expect(new Set(boxes.map((item) => item.middle)).size, label).toBe(1);
            for (const item of boxes.slice(1)) expect(item.height, label).toBeGreaterThanOrEqual(44);
            // 帯の中に収まり、重ならない
            const bar = await header.locator('[data-bar]').evaluate((node) => ({ left: node.getBoundingClientRect().left, right: node.getBoundingClientRect().right, width: node.getBoundingClientRect().width }));
            expect(bar.width, label).toBeLessThanOrEqual(bands ? 1120 : 1280);
            for (const [index, item] of boxes.entries()) {
              expect(item.left, label).toBeGreaterThanOrEqual(bar.left);
              expect(item.right, label).toBeLessThanOrEqual(bar.right);
              if (index > 0) expect(item.left, label).toBeGreaterThanOrEqual(boxes[index - 1].right);
            }
            // 人の場所は、先に幅を取る。中の「ログイン」やアバターも、その幅からはみ出さない（DESIGN005。Linux の書体で、はみ出して隣に触れていた）
            expect(await header.locator('[data-account-slot]').evaluate((node) => node.getBoundingClientRect().width), label).toBe(88);
            await expect(header.locator('[data-account-slot]').getByRole('link'), label).toHaveAttribute('href', signedIn ? /\/account$/ : /\/login\?next=/);
            const fits = await header.locator('[data-account-slot]').evaluate((slot) => ((outer, inner) => inner.left >= outer.left && inner.right <= outer.right)(slot.getBoundingClientRect(), slot.querySelector('a')!.getBoundingClientRect()));
            expect(fits, label).toBe(true);
            if (bands) {
              // 入口：ガラス。濃い地が少し透けて、うしろがぼける。字は白
              const look = await header.locator('[data-bar]').evaluate((node) => ({ blur: ((style) => { const lens = style.backdropFilter; style.backdropFilter = ''; const base = getComputedStyle(node).backdropFilter; style.backdropFilter = lens; return base; })((node as HTMLElement).style), ground: getComputedStyle(node).backgroundColor, ink: getComputedStyle(node.querySelector('a')!).color }));
              expect(look.blur, label).toContain('blur(20px)');
              expect(look.ground, label).toBe('rgba(18, 18, 24, 0.82)');
              expect(look.ink, label).toBe('rgb(245, 245, 247)');
            } else {
              // 中のページ：白 90% の薄い帯と、下に細い線。字は濃い
              const look = await header.evaluate((node) => ({ ground: getComputedStyle(node).backgroundColor, line: getComputedStyle(node).borderBottomWidth, ink: getComputedStyle(node.querySelector('[data-bar] a')!).color }));
              expect(await paintOf(page, look.ground), label).toEqual(await paintOf(page, 'rgb(255 255 255 / 0.9)'));
              expect(look.line, label).toBe('1px');
              expect(look.ink, label).toBe('rgb(17, 17, 20)');
            }
            await page.evaluate(() => window.scrollTo(0, 1200));
            expect(await barBox(page), label).toEqual({ top: bands ? BAR_TOP : 0, height: BAR, position: 'sticky' });
          }
          expect(await readCls(page), label).toBeLessThan(0.1);
          // 下の帯のリンクも 44px 以上
          const footer = await page.getByRole('contentinfo').getByRole('link').evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().height));
          expect(footer.length, label).toBeGreaterThanOrEqual(4);
          for (const size of footer) expect(size, label).toBeGreaterThanOrEqual(44);
        }
      }
    });
  }

  test('1023px 以下：作る、作られた物、商品は、帯のボタンから開く。開くと 44px の行で並び、Escape で閉じる', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const path of ['/', '/made']) {
      await page.goto(path, { waitUntil: 'networkidle' });
      const menu = page.locator('[data-soon] > header').getByRole('button', { name: copy.site.nav.label });
      await expect(menu, path).toHaveAttribute('aria-expanded', 'false');
      await expect(page.locator('#site-links'), path).toBeHidden();
      await menu.click();
      await expect(menu, path).toHaveAttribute('aria-expanded', 'true');
      const links = page.locator('#site-links').getByRole('link');
      await expect(links, path).toHaveText([copy.site.nav.make, copy.site.nav.made, copy.site.nav.products]);
      for (const size of await links.evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().height))) expect(size, path).toBeGreaterThanOrEqual(44);
      await page.keyboard.press('Escape');
      await expect(page.locator('#site-links'), path).toBeHidden();
      await expect(menu, path).toBeFocused();
    }
  });

  test('段を地の色で分けるページは、最初の段が上の帯のうしろまで上がる。ほかのページは、帯の下から始まる（PC でログインした人は、画面の上から）', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    expect(await page.locator('[data-hero]').evaluate((node) => ({ top: Math.round(node.getBoundingClientRect().top), ground: getComputedStyle(node).backgroundColor }))).toEqual({ top: 0, ground: 'rgb(11, 11, 15)' });
    await page.goto('/make');
    expect(await page.locator('main').evaluate((node) => Math.round(node.getBoundingClientRect().top))).toBe(BAR);
    await signInAs(page, SOON_PEOPLE.member.login);
    await page.goto('/make');
    // この端末で初めてのときは、ログインした人の印（html の data-signed）は /api/me の答えの後に付く（DESIGN003）。印が付いてから測る
    await expect(page.locator('html')).toHaveAttribute('data-signed', '1');
    expect(await page.locator('main').evaluate((node) => Math.round(node.getBoundingClientRect().top))).toBe(0);
  });
});

// ---------------------------------------------------------------- 入口（LP）
test.describe('入口（LP）', () => {
  // DESIGN005 で入口を作り直した（12/14 に CEO が「自由に作れ」）。並びは SPEC.md の「画面」の表
  test('段の並び：暗い舞台、作られた物、3つの段、自由と止めるとき、いまの状態。主な動作は書く欄。ほかの道は、作られた物へだけ', async ({ page }) => {
    for (const [path, make, text, site] of [
      ['/', '/make', copy.site.landing, copy.site],
      ['/en', '/en/make', copyEn.site.landing, copyEn.site],
    ] as const) {
      await page.goto(path);
      const base = path === '/en' ? '/en' : '';
      const landing = page.locator('[data-landing]');
      await expect(landing.locator('h1')).toHaveCount(1);
      const sections = landing.locator('section');
      // DESIGN006：題の1文をくり返すだけの3つの段と、最後の段（2つ目の書く欄）を外した（12/15 の CEO の「削れるものは全部削る」）
      expect(await sections.evaluateAll((nodes) => nodes.map((node) => Object.keys((node as HTMLElement).dataset)[0]))).toEqual(['hero', 'made', 'freedom', 'limits']);
      // 地：最初の段は暗い舞台。その下は白。作られた物の大きな1つも、箱に入れない（DESIGN005。白い地に、物と影だけ）
      const grounds = await sections.evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).backgroundColor));
      expect(grounds[0]).toBe('rgb(11, 11, 15)');
      for (const ground of grounds.slice(1)) expect(['rgba(0, 0, 0, 0)', 'rgb(255, 255, 255)']).toContain(ground);
      expect(await landing.locator('[data-exhibit]').evaluate((node) => ((style) => [style.backgroundImage, style.backgroundColor, style.borderRadius])(getComputedStyle(node)))).toEqual(['none', 'rgba(0, 0, 0, 0)', '0px']);
      // 最初の段：いまは聞いているだけだと書く（まだない工程を、あるように見せない）
      await expect(landing.locator('[data-hero]')).toContainText(site.studio.accepting);
      await expect(landing.locator('[data-steps]')).toHaveCount(0);
      // 止める3つは順番ではないので、番号を付けない（DESIGN006）
      await expect(landing.locator('[data-limits] ol > li')).toHaveText(text.limits.items);
      await expect(landing.locator('[data-limits]')).toContainText(text.limits.rest);
      // 準備中のことは、最初の段の1文で1回だけ言う（最後の段を外した。DESIGN006）
      await expect(landing.locator('[data-status]')).toHaveCount(0);
      await expect(landing.getByText(site.studio.accepting)).toHaveCount(1);
      // 主な動作は、最初の段の書く欄（1つだけ）
      const composers = landing.locator('[data-composer]');
      await expect(composers).toHaveCount(1);
      for (const composer of await composers.all()) {
        await expect(composer).toHaveAttribute('action', make);
        await expect(composer.getByRole('textbox', { name: text.composer.label })).toHaveAttribute('placeholder', text.composer.placeholder);
        await expect(composer.getByRole('button', { name: text.start })).toBeVisible();
      }
      // ほかの道は、作られた物へだけ（「すべて見る」と、大きな1つの「設計を見る」。小さな3つは DESIGN006 で外した）。棚が空のあいだ、「商品を見る」は出さない
      expect(await landing.getByRole('link').evaluateAll((links) => links.map((link) => link.getAttribute('href')))).toEqual([`${base}/made`, `${base}/made/keypad-4`]);
      await expect(landing.locator('[data-shelf]')).toHaveCount(0);
      // 「回して見る」は、その場で立体を読む（ページは移らない）
      await expect(landing.locator('[data-turn]')).toHaveAttribute('aria-expanded', 'false');
      // 絵は、設計の立体を撮った絵（背景が透明な正方形）。設計の絵だと近くに書く
      const pictures = landing.locator('img');
      await expect(pictures).toHaveCount(1);
      await expect(landing.locator('[data-render-note]')).toHaveText([text.made.note]);
      for (const picture of await pictures.all()) {
        await expect(picture).toHaveAttribute('width', '800');
        await expect(picture).toHaveAttribute('height', '800');
        expect(await picture.getAttribute('src')).toMatch(/^\/site\/studio\/[a-z0-9-]+-(open|closed)-800\.webp$/);
      }
      // 大きな1つは、名前と見え方を言う
      await expect(landing.locator('[data-exhibit] img')).toHaveAttribute('alt', site.made.alt(site.made.items['keypad-4'].name, site.made.views.exploded));
      await expect(landing.locator('.entry-examples')).toHaveCount(0);
    }
  });

  test('書く欄：暗いガラス（流れる墨の面が透けて、ぼける）。字は 16px 以上。空のまま送っても「作る」へ行く', async ({ page }) => {
    await page.goto('/');
    const composer = page.locator('[data-hero] [data-composer]');
    const look = await composer.evaluate((node) => ({ blur: ((style) => { const lens = style.backdropFilter; style.backdropFilter = ''; const base = getComputedStyle(node).backdropFilter; style.backdropFilter = lens; return base; })((node as HTMLElement).style), ground: getComputedStyle(node).backgroundColor, size: parseFloat(getComputedStyle(node.querySelector('input')!).fontSize), button: node.querySelector('button')!.getBoundingClientRect().width }));
    expect(look.blur).toContain('blur(24px)');
    expect(look.blur).toContain('saturate(1.8)');
    expect(await paintOf(page, look.ground)).toEqual(await paintOf(page, 'rgb(11 11 15 / 0.52)'));
    expect(look.size).toBeGreaterThanOrEqual(16);
    expect(look.button).toBeGreaterThanOrEqual(44);
    await composer.getByRole('button', { name: copy.site.landing.start }).click();
    await expect(page).toHaveURL(/\/make$/);
    await expect(page.locator('[data-make] textarea[name="want"]')).toHaveValue('');
  });

  test('絵：最初の画面には絵を置かない（地の流れる面は CSS の背景）。下の絵は、どれも遅れて読む。箱に入れず、影だけを落とす', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    const landing = page.locator('[data-landing]');
    await expect(landing.locator('[data-hero] img')).toHaveCount(0);
    expect(await landing.locator('[data-hero]').evaluate((node) => getComputedStyle(node).backgroundImage)).toContain('/site/studio/ink.webp');
    // 下の絵は、作られた物の大きな1つだけ（DESIGN006 で、ほかの3つの小さな絵を外した。棚が空のとき）
    await expect(landing.locator('img')).toHaveCount(1);
    await expect(landing.locator('img:not([loading="lazy"])')).toHaveCount(0);
    for (const image of await landing.locator('img').all()) {
      await expect(image).toHaveAttribute('decoding', 'async');
      expect(await image.getAttribute('srcset')).toMatch(/-360\.webp 360w, .*-800\.webp 800w/);
      expect(await image.getAttribute('sizes')).toBeTruthy();
      expect(await image.evaluate((node) => ({ radius: getComputedStyle(node).borderRadius, ground: getComputedStyle(node).backgroundColor }))).toEqual({ radius: '0px', ground: 'rgba(0, 0, 0, 0)' });
    }
    expect(await landing.locator('[data-exhibit] img').evaluate((node) => getComputedStyle(node).filter)).toContain('drop-shadow');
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
      // 題は、最初の段、作られた物、自由の1文、止める3つ（DESIGN006 で、3つの段と最後の段の題を外した）
      expect(headings.length).toBeGreaterThanOrEqual(4);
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
      // 作られた物：「すべて見る」、大きな1つの「回して見る」と「設計を見る」（DESIGN005）。ほかの3つと、最後の書く欄は外した（DESIGN006）
      'main:a:/made',
      'main:button:button',
      'main:a:/made/keypad-4',
      'footer:a:/privacy',
      'footer:a:/about',
      'footer:a:/terms',
      'footer:a:/account',
    ]);
    expect(stops[7]).toContain(copy.site.landing.start);
  });

  test('動き：どの段も隠さない（見えたときに現れる動きを置かない）。動き続けるのは墨の面の流れだけで、段が見えなくなると止まる', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'networkidle' });
    // 現れる動き（Reveal）を使っていた3つの段と最後の段は、DESIGN006 で外した。段ごとに同じ動きで現れる形は、作った感じが強いので戻さない
    await expect(page.locator('[data-landing] [data-reveal]')).toHaveCount(0);
    expect(await page.locator('[data-hero]').evaluate((node) => getComputedStyle(node).opacity)).toBe('1');
    // 字は薄くしない：題の句は、句の外の枠で切って、下からせり上がる
    await expect(page.locator('[data-hero] h1 .rise')).toHaveCount(copy.site.landing.title.length);
    expect(await page.locator('[data-hero] h1 .rise > span').evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).animationName))).toEqual(copy.site.landing.title.map(() => 'rise-in'));
    // 12/15 に CEO が「アニメーションは増やしまくって良いぞ」と言ったので、DESIGN005 の「ひとりでに動かさない」を改めた（DESIGN006）。
    // 読み込みの動きが済んだ後に、時間で動き続けるのは、最初の段のうしろの墨の面だけ（スクロールで動く物は、スクロールの位置で決まるので数えない）
    const ticking = () => page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === 'running' && animation.timeline === document.timeline).map((animation) => (animation as CSSAnimation).animationName));
    await expect.poll(ticking).toEqual(['ink-drift']);
    // 段が画面の外に出ると止まり、戻ると動く（CLAUDE.md「動きの決まり」）
    const ink = () => page.locator('[data-hero]').evaluate((node) => getComputedStyle(node, '::after').animationPlayState);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect.poll(ink).toBe('paused');
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(ink).toBe('running');
    await scrollThrough(page);
    expect(await page.evaluate(() => [...document.querySelectorAll('[data-landing] section')].map((node) => getComputedStyle(node).opacity))).toEqual(['1', '1', '1', '1']);
    // スクロールを奪わない：scroll-snap を使わない
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollSnapType)).toBe('none');
  });

  test('動き：ハブと作るの問いは句ごとにせり上がる。作るは段を進むと、次の書く所が横から入る。作られた物は、形を切り替えると絵が入れ替わる', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, SOON_PEOPLE.member.login);
    const names = (selector: string) => page.locator(selector).evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).animationName));
    await page.goto('/home', { waitUntil: 'networkidle' });
    expect(await names('h1 .rise > span')).toEqual(['rise-in']);

    await page.goto('/make', { waitUntil: 'networkidle' });
    expect(await names('.make-fields')).toEqual(['slide-in']);
    // 段を進むと、書く所を作り直す（作り直した物に、動きがもう一度かかる）。書いた値は残る（上の state にある）
    await page.locator('.make-fields').evaluate((node) => node.setAttribute('data-old', ''));
    await page.locator('[data-make] textarea[name="want"]').fill('机の上で使う、小さな時計。');
    await page.locator('[data-make] button[type="submit"]').click();
    await expect(page.locator('[data-make]')).toHaveAttribute('data-step', 'now');
    await expect(page.locator('.make-fields[data-old]')).toHaveCount(0);
    expect(await names('.make-fields')).toEqual(['slide-in']);
    expect(await names('h1 .rise > span')).toEqual(copy.site.make.steps.now.title.map(() => 'rise-in'));

    await page.goto('/made', { waitUntil: 'networkidle' });
    await page.locator('.design-object > span').first().evaluate((node) => node.setAttribute('data-old', ''));
    await page.locator('[data-made-page] [role="tab"]').nth(1).click();
    await expect(page.locator('.design-object > span[data-old]')).toHaveCount(0);
    expect(await names('.design-object > span')).toEqual(MADE.map(() => 'swap-in'));
  });

  test('動きを減らす設定：何も隠さず、何も動かさない（現れる動きも、押した手ごたえも）', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const path of ['/', '/home']) {
      if (path === '/home') await signInAs(page, SOON_PEOPLE.member.login);
      await page.goto(path, { waitUntil: 'networkidle' });
      // 見えたときに現れる動きは、DESIGN006 で入口から外した（ハブには、もとからない。DESIGN004）。どの段も、隠さず、ずらさない
      await expect(page.locator('[data-reveal]')).toHaveCount(0);
      expect(await page.locator('main section').evaluateAll((nodes) => nodes.length > 0 && nodes.every((node) => getComputedStyle(node).opacity === '1' && getComputedStyle(node).transform === 'none')), path).toBe(true);
      // 題の句はせり上がらず、墨の面は流れない（DESIGN006 の動き）
      expect(await page.locator('h1 .rise > span').evaluateAll((nodes) => nodes.length > 0 && nodes.every((node) => getComputedStyle(node).animationName === 'none')), path).toBe(true);
      if (path === '/') expect(await page.locator('[data-hero]').evaluate((node) => getComputedStyle(node, '::after').content), path).toBe('none');
      // 押した手ごたえ（press）：書く欄の送るボタンと、入口の「回して見る」
      expect(await page.locator('[data-composer] button').first().evaluate((node) => getComputedStyle(node).transitionDuration), path).toBe('0s');
      if (path === '/') expect(await page.locator('[data-turn]').evaluate((node) => getComputedStyle(node).transitionDuration), path).toBe('0s');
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

  test('並び：問い、書く欄、いまの受付の1文、頼んだ物（PC は左の列と知らせ）だけ。作り話の数や日は出さない', async ({ page }) => {
    for (const [path, text, site] of [
      ['/home', copy.site.hub, copy.site],
      ['/en/home', copyEn.site.hub, copyEn.site],
    ] as const) {
      // モバイル：頼んだ物の新しい3件が、ハブに並ぶ（DESIGN005。PC では左の列にある）
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(path);
      const hub = page.locator('[data-hub]');
      await expect(hub.locator('h1')).toHaveCount(1);
      // あいさつは出さない（DESIGN006。だれかは、左の列と上の帯に出ている）
      await expect(hub.locator('[data-hello]')).toHaveCount(0);
      await expect(hub.locator('[data-hub-top] [data-composer]')).toHaveCount(1);
      // まだない工程を、あるように見せない：いまは聞いているだけだと書く
      await expect(hub.locator('[data-hub-top]')).toContainText(site.studio.accepting);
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
      // 作られた物、棚、入口への道は、ハブに並べない（DESIGN006。行き先の「作られた物」「商品」にある）
      await expect(hub.locator('[data-made]')).toHaveCount(0);
      await expect(hub.locator('[data-shelf]')).toHaveCount(0);
      await expect(hub.locator('a[href$="/welcome"]')).toHaveCount(0);
      // PC：頼んだ物は左の列（新しい順）。ハブには、知らせ（進み具合が変わった2件。本人の記録だけ）
      await page.setViewportSize({ width: 1440, height: 900 });
      await expect(hub.locator('[data-wants]')).toBeHidden();
      await expect(page.locator('[data-rail-wants] a')).toHaveText([...SAMPLE].reverse());
      await expect(hub.locator('[data-hub-feed] [data-event]').first()).toBeVisible();
    }
  });

  for (const { width, height } of WIDTHS) {
    test(`幅${width}：axe の重い違反が 0、横のはみ出しが 0（日本語と英語）`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      for (const path of ['/home', '/en/home']) {
        await page.goto(path);
        await expect(page.locator('[data-want-item]')).toHaveCount(3);
        // PC は知らせ、モバイルは頼んだ物の行（DESIGN005）
        await expect(page.locator(width >= 1024 ? '[data-event]' : '[data-want-item]').first()).toBeVisible();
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
    // 知らせは、進み具合が変わった2件（読みました、設計しています）。伝えたことは知らせにしない（DESIGN005）
    const events = await page.locator('[data-event]').count();
    expect(events).toBe(2);
    await expect(page.locator('[data-shelf]')).toHaveCount(0);
    const request = expect.stringMatching(/^main:a:\/requests\/[0-9a-f]{32}$/);
    const listed = expect.stringMatching(/^rail:a:\/requests\/[0-9a-f]{32}$/);
    // PC でログインした人：上の帯は出さず、左の列が同じ役をする（DESIGN005）。だから、隠れない境は画面の上
    const stops = await tabThrough(page, 'ハブ', 0);
    expect(stops.map((stop) => stop.split(':').slice(0, 3).join(':'))).toEqual([
      // 左の列：「Ludion」、5つの場所、本人の頼んだ物（新しい順に3件）、言語、本人
      'rail:a:/',
      'rail:a:/home',
      'rail:a:/requests',
      'rail:a:/make',
      'rail:a:/made',
      'rail:a:/products',
      listed,
      listed,
      listed,
      'rail:a:/en/home',
      'rail:a:/account',
      'main:input:text',
      'main:button:submit',
      // 知らせ：「すべて見る」と、1つごとに、その1件への道
      'main:a:/requests',
      ...Array<unknown>(events).fill(request),
      // 作られた物と入口への道は、DESIGN006 でハブから外した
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
