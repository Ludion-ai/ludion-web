// DESIGN003：頼んだ物の1件のページ、運営の返事、ログインした人の帯、作られた物のページ（live）。
// 見るのは、持ち主だけが読めること、HTML に人の物が入らないこと、帯が出る人と出ない人、画面が動かないこと。
// ガラス（屈折、字の読みやすさ）は third-glass.live.spec.ts。

import { expect, test, type Page } from '@playwright/test';
import { SOON_PEOPLE } from '../scripts/soon-fixture.mjs';
import { copy } from '../src/copy';
import { copyEn } from '../src/copy.en';
import { MADE } from '../src/made';
import { checkScreen, readCls, scrollThrough, tabThrough, watchCls, WIDTHS } from './design-landing';
import { keepLocal, signInAs, signInOperator } from './soon-helpers';
import { ask, cancel, clear, d1, detail, mark, ownWants, quote, reply, send, today, visitorOf } from './third-helpers';
import { Visitor, ownOrigin } from './visitor';

test.beforeEach(async ({ page }) => {
  await keepLocal(page);
});

// ---------------------------------------------------------------- 頼んだ物の1件
test.describe('頼んだ物の1件：読めるのは本人だけ', () => {
  test('ページ：ログインしていない人はログインへ。HTML と題に、頼んだ物の中身は入らない。共有のキャッシュに置かない', async () => {
    const member = await visitorOf('member');
    await clear(member);
    const want = mark('secret-want');
    const id = await ask(member, { want, why: mark('secret-why') });

    const guest = new Visitor();
    for (const [path, to] of [
      ['/requests', '/login?next=%2Frequests'],
      [`/requests/${id}`, `/login?next=${encodeURIComponent(`/requests/${id}`)}`],
      ['/en/requests', '/en/login?next=%2Fen%2Frequests'],
    ]) {
      const response = await guest.fetch(path);
      expect(response.status, path).toBe(302);
      expect(response.headers.get('location'), path).toBe(to);
      expect(response.headers.get('Cache-Control'), path).toBe('private, no-store');
    }

    // 本人にも、ほかの会員にも、同じ HTML（中身は、載った後に API で読む）
    const other = await visitorOf('pageLeaver');
    const pages = [];
    for (const visitor of [member, other]) {
      const response = await visitor.fetch(`/requests/${id}`);
      expect(response.status).toBe(200);
      expect(response.headers.get('Cache-Control')).toBe('private, no-store');
      const body = await response.text();
      expect(body).not.toContain('secret-want');
      expect(body).not.toContain('secret-why');
      expect(body).toContain(`<title>${copy.site.requests.itemTitle}</title>`);
      expect(body).not.toContain('og:image');
      pages.push(body.replace(/nonce="[^"]*"/g, ''));
    }
    expect(pages[0]).toBe(pages[1]);
    const list = await member.fetch('/requests');
    expect(list.status).toBe(200);
    expect(list.headers.get('Cache-Control')).toBe('private, no-store');
    expect(await list.text()).not.toContain('secret-want');
    // 形の違う番号は、ほかの「ない道」と同じに、/ へ移す
    const odd = await member.fetch('/requests/abc');
    expect(odd.status).toBe(302);
    expect(odd.headers.get('location')).toBe('/');
    await clear(member);
  });

  test('口：本人には、書いた物の全部と、進み具合と、返事。ほかの人、ログインしていない人、形の違う番号は、読めない', async () => {
    const member = await visitorOf('member');
    const other = await visitorOf('pageLeaver');
    await clear(member);
    const want = mark('own');
    const id = await ask(member, { want, why: 'なぜ', now_doing: 'substitute', price_yen: 1200, x_handle: 'someone' });

    const mine = await detail(member, id);
    expect(mine.response.status).toBe(200);
    expect(mine.response.headers.get('Cache-Control')).toContain('no-store');
    expect(Object.keys(mine.want!).sort()).toEqual(['created_day', 'id', 'now_doing', 'price_yen', 'reply', 'reply_day', 'status', 'status_day', 'want', 'why', 'x_handle']);
    expect(mine.want).toMatchObject({ id, want, why: 'なぜ', now_doing: 'substitute', price_yen: 1200, x_handle: 'someone', created_day: today(), status: 'received', status_day: null, reply: null, reply_day: null });

    // ほかの人の物と、ない物は、同じ 404（あるかどうかも分からない）
    expect((await detail(other, id)).response.status).toBe(404);
    expect((await detail(member, 'f'.repeat(32))).response.status).toBe(404);
    expect((await detail(member, 'abc')).response.status).toBe(404);
    expect((await detail(new Visitor(), id)).response.status).toBe(401);
    await clear(member);
  });

  test('返事：書けるのは運営だけ。本人のページの口にだけ出る。進み具合を変えた日が残る。運営の一覧に、だれの物かは出ない', async () => {
    const member = await visitorOf('member');
    const other = await visitorOf('pageLeaver');
    const operator = await visitorOf('operator');
    await clear(member);
    const want = mark('replied');
    const id = await ask(member, { want });
    const text = mark('reply');

    // 運営でない人には、ない口。ほかのサイトからの POST は 403
    expect((await reply(member, id, text)).status).toBe(404);
    expect((await reply(new Visitor(), id, text)).status).toBe(404);
    expect((await reply(operator, id, text, 'https://evil.example')).status).toBe(403);
    expect((await reply(operator, id, text, null)).status).toBe(403);
    expect((await detail(member, id)).want!.reply).toBeNull();
    // 形の違う物は受けない
    expect((await reply(operator, id, 'x'.repeat(1001))).status).toBe(400);
    expect((await reply(operator, id, 12)).status).toBe(400);
    expect((await reply(operator, id, 'a\u0000b')).status).toBe(400);
    expect((await reply(operator, 'f'.repeat(32), text)).status).toBe(404);

    expect((await reply(operator, id, `  ${text}  `)).status).toBe(200);
    expect((await detail(member, id)).want).toMatchObject({ reply: text, reply_day: today() });
    // 本人の一覧の口には、返事を出さない（1件のページでだけ読む）。ほかの人には、1件も読めない
    expect(JSON.stringify(await ownWants(member))).not.toContain(text);
    expect((await detail(other, id)).response.status).toBe(404);

    // 進み具合を変えると、その日が残る
    expect((await operator.post(`/api/review/wants/${id}/status`, { status: 'read' })).status).toBe(200);
    expect((await detail(member, id)).want).toMatchObject({ status: 'read', status_day: today() });

    // 運営の一覧：返事と、アカウントに結ばれているか（はい、いいえ）だけが増える。だれの物かは出ない
    const loose = mark('loose');
    expect((await send(new Visitor(), { want: loose })).status).toBe(201);
    const listed = ((await (await operator.fetch('/api/review/wants')).json()) as { wants: Record<string, unknown>[] }).wants;
    const linkedRow = listed.find((row) => row.id === id)!;
    const looseRow = listed.find((row) => row.want === loose)!;
    expect(linkedRow).toMatchObject({ reply: text, linked: 1 });
    expect(looseRow).toMatchObject({ reply: null, linked: 0 });
    expect(Object.keys(linkedRow)).not.toContain('user_id');
    expect(JSON.stringify(listed)).not.toContain('soon-user-');
    const csv = await (await operator.fetch('/api/review/wants.csv')).text();
    expect(csv).not.toContain('soon-user-');
    expect(csv).not.toContain(text);
    // アカウントに結ばれていない物には、返事を置けない（読める人がいないため）
    expect((await reply(operator, looseRow.id as string, text)).status).toBe(409);
    expect(d1(`SELECT reply FROM wants WHERE id = ${quote(looseRow.id as string)}`)).toEqual([{ reply: null }]);

    // 空にすると、返事は消える
    expect((await reply(operator, id, '   ')).status).toBe(200);
    expect((await detail(member, id)).want).toMatchObject({ reply: null, reply_day: null });
    // 取り消すと、返事ごと行が消える
    expect((await reply(operator, id, text)).status).toBe(200);
    expect((await cancel(member, id)).status).toBe(204);
    expect(d1(`SELECT id FROM wants WHERE id = ${quote(id)} OR reply = ${quote(text)}`)).toEqual([]);
    expect((await detail(member, id)).response.status).toBe(404);
    d1(`DELETE FROM wants WHERE want = ${quote(loose)}`);
  });

  test('画面：ハブから1件へ。書いた物、進み具合の流れ、返事、伝えた中身が出る。ほかの人には「見つかりません」。取り消すと一覧へ戻る', async ({ page, browser }) => {
    const member = await visitorOf('member');
    const operator = await visitorOf('operator');
    await clear(member);
    const want = mark('画面の物');
    const id = await ask(member, { want, why: '机が狭いから', now_doing: 'enduring', price_yen: 3000 });
    const text = copy.site.requests;

    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, SOON_PEOPLE.member.login);
    await page.goto('/home');
    // PC では、頼んだ物は左の列にある。伝えただけの物は、知らせには出ない（DESIGN005）
    await page.locator('[data-rail-wants] a').first().click();
    await expect(page).toHaveURL(new RegExp(`/requests/${id}$`));
    await expect(page).toHaveTitle(text.itemTitle);
    await expect(page.locator('[data-request-title]')).toHaveText(want);
    // 進み具合：今の段は「受け取りました」だけ。先の段は「まだ」で、日も見こみも出ない
    const steps = page.locator('[data-request-steps] > li');
    await expect(steps).toHaveCount(5);
    await expect(page.locator('[data-request-steps] [aria-current="step"]')).toHaveAttribute('data-step', 'received');
    await expect(page.locator('[data-request-steps] [data-reached]')).toHaveCount(1);
    await expect(steps.nth(2)).toContainText(text.steps.notYet);
    await expect(steps.nth(2)).not.toContainText(/\d{4}/);
    // 返事の段は、運営が書くまで出さない（DESIGN006。「まだ、返事はありません。」の段を外した）
    await expect(page.locator('[data-request-reply]')).toHaveCount(0);
    await expect(page.getByText('机が狭いから')).toBeVisible();
    await expect(page.getByText(copy.wants.yen(3000))).toBeVisible();

    // 進んだ日が残っていない物（列を足す前に進んだ物）は、「今はここ」とだけ出す。送った日を、進んだ日として出さない
    d1(`UPDATE wants SET status = 'read', status_day = NULL WHERE id = ${quote(id)}`);
    await page.reload();
    await expect(page.locator('[data-request-steps] [aria-current="step"]')).toHaveAttribute('data-step', 'read');
    await expect(page.locator('[data-request-steps] [aria-current="step"] p').last()).toHaveText(text.steps.now);
    d1(`UPDATE wants SET status = 'received' WHERE id = ${quote(id)}`);

    // 運営が読み、返事を書くと、読み直した本人のページに出る
    const answer = mark('運営の返事');
    expect((await operator.post(`/api/review/wants/${id}/status`, { status: 'read' })).status).toBe(200);
    expect((await reply(operator, id, answer)).status).toBe(200);
    await page.reload();
    await expect(page.locator('[data-request-steps] [aria-current="step"]')).toHaveAttribute('data-step', 'read');
    await expect(page.locator('[data-request-steps] [data-reached]')).toHaveCount(2);
    await expect(page.locator('[data-request-steps] [aria-current="step"] p').last()).toContainText(/\d{4}/);
    await expect(page.locator('[data-request-reply]')).toContainText(answer);

    // ほかの会員が同じ住所を開いても、中身は出ない
    const context = await browser.newContext({ baseURL: ownOrigin() });
    const stranger = await context.newPage();
    await keepLocal(stranger);
    await signInAs(stranger, SOON_PEOPLE.pageLeaver.login);
    await stranger.goto(`/requests/${id}`, { waitUntil: 'networkidle' });
    await expect(stranger.locator('[data-request-title]')).toHaveText(text.missing.title);
    await expect(stranger.locator('body')).not.toContainText(want);
    await expect(stranger.locator('body')).not.toContainText(answer);
    await expect(stranger.locator('[data-request-steps]')).toHaveCount(0);
    await context.close();

    // 取り消す：たずねてから消し、一覧へ戻る
    await page.locator('[data-request-cancel]').click();
    await page.getByRole('button', { name: copy.site.hub.wants.cancelYes }).click();
    await expect(page).toHaveURL(/\/requests$/);
    await expect(page.locator('[data-wants-empty]')).toBeVisible();
    expect(await ownWants(member)).toEqual([]);
  });

  test('運営の画面：アカウントに結ばれた物にだけ、返事の欄が出る。書いて置くと、本人の口に出る', async ({ page }) => {
    const member = await visitorOf('member');
    await clear(member);
    const want = mark('返事を待つ物');
    const loose = mark('結ばれていない物');
    const id = await ask(member, { want });
    expect((await send(new Visitor(), { want: loose })).status).toBe(201);

    await signInOperator(page);
    await page.goto('/admin/wants');
    const row = page.locator('[data-want-row]', { hasText: want });
    const answer = mark('画面からの返事');
    await row.getByLabel(copy.wants.reply.label).fill(answer);
    await row.getByRole('button', { name: copy.wants.reply.save }).click();
    await expect(row.getByRole('status')).toHaveText(copy.wants.reply.saved);
    expect((await detail(member, id)).want!.reply).toBe(answer);
    const looseRow = page.locator('[data-want-row]', { hasText: loose });
    await expect(looseRow.locator('[data-want-unlinked]')).toBeVisible();
    await expect(looseRow.locator('[data-want-reply]')).toHaveCount(0);
    await clear(member);
    d1(`DELETE FROM wants WHERE want = ${quote(loose)}`);
  });
});

// ---------------------------------------------------------------- ログインした人の帯
const DOCK_PATHS = ['/home', '/requests', '/make', '/made', '/products'];

test.describe('ログインした人の帯', () => {
  test('ログインした人：どの中のページにも帯が出て、今いる所に印が付く。上の帯の道は、帯に任せる', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    // 読みこみの途中（DOMContentLoaded。React が動く前）に、もう印が付いているかを残す
    await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => ((window as unknown as { __signed: boolean }).__signed = document.documentElement.hasAttribute('data-signed'))));
    await signInAs(page, SOON_PEOPLE.member.login);
    for (const path of DOCK_PATHS) {
      await page.goto(path, { waitUntil: 'networkidle' });
      const dock = page.getByRole('navigation', { name: copy.site.nav.dock });
      await expect(dock, path).toBeVisible();
      expect(await dock.getByRole('link').evaluateAll((links) => links.map((link) => link.getAttribute('href'))), path).toEqual(DOCK_PATHS);
      await expect(dock.locator('[aria-current="page"]'), path).toHaveAttribute('href', path);
      await expect(page.locator('[data-bar-nav]'), path).toBeHidden();
    }
    // 本人だけのページでないページ（HTML は人で変わらない）でも、端末の印を <head> の台本が読み、React が動く前から帯を出す
    expect(await page.evaluate(() => localStorage.getItem('ld-signed'))).toBe('1');
    expect(await (await page.request.get('/made')).text()).not.toContain('data-signed="1"');
    await page.goto('/made');
    expect(await page.evaluate(() => (window as unknown as { __signed: boolean }).__signed)).toBe(true);
    // 1件のページでは、その親に印が付く
    await page.goto('/made/lamp');
    await expect(page.locator('[data-dock] [aria-current="page"]')).toHaveAttribute('href', '/made');
    // 英語では、英語の道へ
    await page.goto('/en/made');
    await expect(page.getByRole('navigation', { name: copyEn.site.nav.dock }).locator('[aria-current="page"]')).toHaveAttribute('href', '/en/made');
  });

  test('ログインしていない人：帯は出ない。入口（LP）では、端末に印が残っていても、一瞬も出ない', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const path of ['/', '/made', '/make', '/products', '/made/lamp']) {
      await page.goto(path, { waitUntil: 'networkidle' });
      await expect(page.locator('[data-dock]'), path).toBeHidden();
      await expect(page.locator('[data-bar-nav]'), path).toBeVisible();
    }
    expect(await (await new Visitor().fetch('/')).text()).toContain('data-anon');

    // 端末に印が残っている（前にログインした）：入口は、読みこみの間も帯を出さない。ほかのページは、だれかを確かめたら消す
    await page.addInitScript(() => {
      localStorage.setItem('ld-signed', '1');
      document.addEventListener('DOMContentLoaded', () => ((window as unknown as { __signed: boolean }).__signed = document.documentElement.hasAttribute('data-signed')));
    });
    await page.goto('/', { waitUntil: 'networkidle' });
    expect(await page.evaluate(() => (window as unknown as { __signed: boolean }).__signed)).toBe(false);
    await expect(page.locator('[data-dock]')).toBeHidden();
    await page.goto('/made', { waitUntil: 'networkidle' });
    await expect(page.locator('[data-dock]')).toBeHidden();
    await expect(page.locator('[data-bar-nav]')).toBeVisible();
  });

  for (const { width, height } of WIDTHS) {
    test(`幅${width}：帯が出ても、画面が動かない（CLS が 0.1 未満）。横にはみ出さない`, async ({ page }) => {
      const member = await visitorOf('member');
      await clear(member);
      const id = await ask(member, { want: '机の端に付く、小さな明かり。', why: '手元が暗いから' });
      await page.setViewportSize({ width, height });
      await watchCls(page);
      await signInAs(page, SOON_PEOPLE.member.login);
      // 1回目は /home（サーバーが印を付ける）。そのあとは、端末の印で、読みこむ前から帯が出る
      // アカウントと商品も（DESIGN005。本人が確定する前後で動かない）。最後は /make（下の帯とフッターの重なりを見るページ）
      for (const path of ['/home', '/requests', `/requests/${id}`, '/made', '/made/lamp', '/account', '/products', '/make']) {
        await page.goto(path, { waitUntil: 'networkidle' });
        await expect(page.locator('[data-dock]')).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        await scrollThrough(page);
        const cls = await readCls(page);
        console.log(`D3-CLS width=${width} path=${path.replace(id, ':id')} cls=${cls.toFixed(4)}`);
        expect(cls, path).toBeLessThan(0.1);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), path).toBeLessThanOrEqual(0);
      }
      // 帯は、いちばん下でも、下の帯（フッター）の道に重ならない
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const dock = (await page.locator('[data-dock]').boundingBox())!;
      for (const link of await page.locator('footer a').all()) {
        const box = (await link.boundingBox())!;
        const apart = box.y + box.height <= dock.y || box.y >= dock.y + dock.height || box.x + box.width <= dock.x || box.x >= dock.x + dock.width;
        expect(apart, `${width} ${await link.textContent()}`).toBe(true);
      }
      await clear(member);
    });
  }

  test('キーボードだけで、上の帯、帯、中身、下の帯の順にたどれる。focus の印が見える。狭い画面で、帯の下に隠れきらない', async ({ page }) => {
    const member = await visitorOf('member');
    await clear(member);
    await ask(member, { want: 'キーボードでたどる物' });
    await signInAs(page, SOON_PEOPLE.member.login);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/requests', { waitUntil: 'networkidle' });
    await expect(page.locator('[data-want-item]')).toHaveCount(1);
    const stops = await tabThrough(page, '頼んだ物', 0);
    expect(stops.map((stop) => stop.split(':').slice(0, 3).join(':'))).toEqual([
      // 左の列：「Ludion」、5つの場所、本人の頼んだ物（その1件への道）、言語、本人
      'rail:a:/',
      'rail:a:/home',
      'rail:a:/requests',
      'rail:a:/make',
      'rail:a:/made',
      'rail:a:/products',
      expect.stringMatching(/^rail:a:\/requests\/[0-9a-f]{32}$/),
      'rail:a:/en/requests',
      'rail:a:/account',
      // 中身（PC は、いちばん新しい物）の、取り消し
      'main:button:button',
      'footer:a:/privacy',
      'footer:a:/about',
      'footer:a:/terms',
      'footer:a:/account',
    ]);

    // 狭い画面：帯は下。Tab で止まった所が、帯の下に隠れきらない（WCAG 2.4.11）
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/make', { waitUntil: 'networkidle' });
    for (let step = 0; step < 40; step += 1) {
      await page.keyboard.press('Tab');
      const hidden = await page.evaluate(() => {
        const node = document.activeElement as HTMLElement | null;
        const dock = document.querySelector('[data-dock]')!;
        if (!node || node === document.body || dock.contains(node) || node.closest('header')) return false;
        const box = node.getBoundingClientRect();
        const bar = dock.getBoundingClientRect();
        return box.top >= bar.top && box.bottom <= bar.bottom && box.left >= bar.left && box.right <= bar.right;
      });
      expect(hidden, `step ${step}`).toBe(false);
    }
    await clear(member);
  });

  test('ページの間は、なめらかに移る。動きを減らす設定では、移らせず、何も動かさない', async ({ page }) => {
    await page.addInitScript(() => addEventListener('pagereveal', (event) => ((window as unknown as { __moved: boolean }).__moved = (event as unknown as { viewTransition: unknown }).viewTransition !== null)));
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, SOON_PEOPLE.member.login);
    await page.goto('/home', { waitUntil: 'networkidle' });
    await page.locator('[data-dock] a[href="/made"]').click();
    await expect(page).toHaveURL(/\/made$/);
    await expect(page.locator('[data-made-card]')).toHaveCount(MADE.length);
    expect(await page.evaluate(() => (window as unknown as { __moved: boolean }).__moved)).toBe(true);

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/home', { waitUntil: 'networkidle' });
    await page.locator('[data-dock] a[href="/made"]').click();
    await expect(page).toHaveURL(/\/made$/);
    await expect(page.locator('[data-made-card]')).toHaveCount(MADE.length);
    expect(await page.evaluate(() => (window as unknown as { __moved: boolean }).__moved)).toBe(false);
    for (const path of ['/made', '/made/lamp', '/requests']) {
      await page.goto(path, { waitUntil: 'networkidle' });
      await page.evaluate(() => window.scrollTo(0, 600));
      expect(await page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === 'running').length), path).toBe(0);
      expect(await page.locator('.aurora').evaluateAll((nodes) => nodes.every((node) => getComputedStyle(node).animationName === 'none')), path).toBe(true);
    }
  });
});

// ---------------------------------------------------------------- 作られた物
test.describe('作られた物', () => {
  test('一覧と1件：HTML に、共有のための題と絵が入る。絵は、このサイトの設計の絵。ない物は 404', async () => {
    const guest = new Visitor();
    for (const [path, title, description] of [
      ['/made', copy.site.made.pageTitle, copy.site.made.description],
      ['/en/made', copyEn.site.made.pageTitle, copyEn.site.made.description],
      ['/made/lamp', copy.site.made.itemTitle(copy.site.made.items.lamp.name), copy.site.made.items.lamp.about],
      ['/en/made/light-3', copyEn.site.made.itemTitle(copyEn.site.made.items['light-3'].name), copyEn.site.made.items['light-3'].about],
    ] as const) {
      const response = await guest.fetch(path);
      expect(response.status, path).toBe(200);
      const body = await response.text();
      expect(body, path).toContain(`<title>${title}</title>`);
      expect(body, path).toContain(`<meta property="og:title" content="${title}"`);
      expect(body, path).toContain(`<meta name="description" content="${description}"`);
      const image = /<meta property="og:image" content="([^"]+)"/.exec(body)?.[1];
      expect(image, path).toMatch(/\/site\/[a-z0-9-]+-1200\.webp$/);
      const picture = await guest.fetch(new URL(image!).pathname);
      expect(picture.status, image).toBe(200);
      expect(picture.headers.get('Content-Type'), image).toBe('image/webp');
      expect((await picture.arrayBuffer()).byteLength, image).toBeGreaterThan(1000);
      // HTML は、人で変わらない
      expect(body, path).not.toContain('data-signed="1"');
    }
    for (const path of ['/made/no-such-thing', '/en/made/nope']) expect((await guest.fetch(path)).status, path).toBe(404);
    // 形の違う名前は、ほかの「ない道」と同じに、/ へ移す
    expect((await guest.fetch('/made/Lamp')).status).toBe(302);
  });

  test('画面：一覧の絵から1件へ。1件から一覧へ戻れる', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/made', { waitUntil: 'networkidle' });
    await expect(page.locator('[data-made-card]')).toHaveCount(MADE.length);
    await expect(page.getByText(copy.site.landing.made.note)).toBeVisible();
    await page.locator('[data-made-card="lamp"] a.design-object').click();
    await expect(page).toHaveURL(/\/made\/lamp$/);
    await page.locator('[data-made-item] [data-made-back]').click();
    await expect(page).toHaveURL(/\/made$/);
  });

  // 見る物ごとにページを分け、前の立体の後片付けが、次の絵の読み込みに影響しないようにする。
  for (const item of MADE) {
    test(`${item.slug}：1件の「絵」で、その物の絵を全部見られる。値段、作った数は書かない`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`/made/${item.slug}`, { waitUntil: 'networkidle' });
      const name = copy.site.made.items[item.slug].name;
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
      await expect(page).toHaveTitle(copy.site.made.itemTitle(name));
      // 絵は、1つの場所で切り替えて見る（DESIGN004）。小さな絵を押すと、その絵が出る
      await page.locator('#made-tab-pictures').click();
      const views = page.locator('[data-made-views] button');
      await expect(views).toHaveCount(item.pictures.length);
      for (const [index, picture] of item.pictures.entries()) {
        await views.nth(index).click();
        const shown = page.locator(`[data-made-picture="${picture.name}"] img`);
        await expect(shown).toHaveCount(1);
        await expect.poll(() => shown.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0 && image.alt.length > 0)).toBe(true);
      }
      // ほかの物への道は、行き先の「作られた物」にあるので、1件のページには並べない（DESIGN006）
      await expect(page.locator('[data-made-others]')).toHaveCount(0);
      // 設計の絵だと、はっきり書く。値段、作った数は出さない（基板の大きさと部品の数は、設計の出力から出す。DESIGN004。fourth.live.spec.ts が、出力と同じかを見る）
      await expect(page.getByText(copy.site.landing.made.note)).toBeVisible();
      expect(await page.locator(`[data-made-item="${item.slug}"]`).innerText()).not.toMatch(/[¥￥円]|\d\s*(g|台)/);
    });
  }
});

// ---------------------------------------------------------------- 画面の検査

/**
 * Tab だけで、ページを始めから終わりまでたどる（DESIGN005 の終わりの条件 4「キーボードだけでたどれる」）。
 * 止まった所には focus の印（2px 以上の outline）が見え、画面の中にあり、上の帯の下と、モバイルの下の帯の下に隠れない。
 * 最後に、中身（main）の押せる物に、全部止まったかを見る（組の中で矢印で移る物は、組の1つだけが Tab で止まる）。
 */
async function walk(page: Page, label: string) {
  expect(await page.locator('main').count(), label).toBe(1);
  await page.evaluate(() => window.scrollTo(0, 0));
  for (let step = 0; step < 150; step += 1) {
    await page.keyboard.press('Tab');
    const stop = await page.evaluate(() => {
      const node = document.activeElement as HTMLElement | null;
      if (!node || node === document.body || node.dataset.walked) return null;
      node.dataset.walked = '1';
      // 書く欄（Composer）の入力は、印を欄の全体に出す
      const ringed = node.tagName === 'INPUT' && node.closest('[data-composer]') ? (node.closest('[data-composer]') as HTMLElement) : node;
      const style = getComputedStyle(ringed);
      const box = node.getBoundingClientRect();
      // 帯の中の物は、帯と一緒にいつも見えている
      const fixed = node.closest('header, [data-bar], [data-rail], [data-dock]') !== null;
      const top = Math.max(0, ...[...document.querySelectorAll('[data-bar]')].map((bar) => bar.getBoundingClientRect()).filter((bar) => bar.height > 0).map((bar) => bar.bottom));
      const dock = document.querySelector('[data-dock]')?.getBoundingClientRect();
      const underDock = !!dock && dock.height > 0 && box.top >= dock.top && box.bottom <= dock.bottom && box.left >= dock.left && box.right <= dock.right;
      return {
        key: `${node.tagName.toLowerCase()}:${node.getAttribute('href') ?? node.getAttribute('name') ?? node.getAttribute('type') ?? ''}:${(node.getAttribute('aria-label') ?? node.textContent ?? '').trim().slice(0, 30)}`,
        outline: style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2,
        clear: fixed || (box.top >= top - 1 && box.bottom <= window.innerHeight + 1 && !underDock),
      };
    });
    if (!stop) break;
    expect(stop.outline, `${label} focus の印：${stop.key}`).toBe(true);
    expect(stop.clear, `${label} 帯に隠れない：${stop.key}`).toBe(true);
  }
  const missed = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('main :is(a[href], button, input, textarea, select, [tabindex])')]
      .filter((node) => node.tabIndex >= 0 && !node.matches(':disabled') && !node.closest('[inert]') && !(node instanceof HTMLInputElement && node.type === 'radio' && !node.checked))
      .filter((node) => node.getClientRects().length > 0 && getComputedStyle(node).visibility !== 'hidden' && !node.dataset.walked)
      .map((node) => node.outerHTML.slice(0, 120)),
  );
  expect(missed, `${label} Tab で止まらない物`).toEqual([]);
}

test.describe('新しい画面の検査', () => {
  let id = '';
  test.beforeAll(async () => {
    const member = await visitorOf('member');
    await clear(member);
    id = await ask(member, { want: '机の端に付く、小さな明かり。手を近づけると点く。', why: '手元が暗いから', price_yen: 5000 });
    const operator = await visitorOf('operator');
    expect((await reply(operator, id, 'テストの返事です。')).status).toBe(200);
  });
  test.afterAll(async () => {
    await clear(await visitorOf('member'));
  });

  for (const { width, height } of WIDTHS) {
    test(`幅${width}：axe の serious と critical が 0、横へのはみ出しが 0（日本語と英語）`, async ({ page }) => {
      test.setTimeout(240_000);
      await page.setViewportSize({ width, height });
      // ログインしていない人の「作られた物」と、ログインの画面（DESIGN005 で形を変えた）
      for (const path of ['/made', '/en/made/lamp', '/login', '/en/login']) {
        await page.goto(path, { waitUntil: 'networkidle' });
        await checkScreen(page, `${path} ${width}（ログインなし）`);
      }
      await signInAs(page, SOON_PEOPLE.member.login);
      for (const prefix of ['', '/en']) {
        for (const path of ['/home', '/requests', `/requests/${id}`, `/requests/${'f'.repeat(32)}`, '/made', '/made/lamp', '/made/keypad-4', '/made/light-3', '/make', '/products', '/account']) {
          await page.goto(`${prefix}${path}`, { waitUntil: 'networkidle' });
          await expect(page.locator('[data-dock]')).toBeVisible();
          if (path === `/requests/${id}`) await expect(page.locator('[data-request-reply]')).toContainText('テストの返事');
          await checkScreen(page, `${prefix}${path} ${width}`);
        }
      }
      // 棚の1つ（DESIGN005 で形を変えた）。運営が置く試しの物で、見たら棚から下ろす（live は1つずつ流すので、ほかの試験は棚の物を見ない）
      const operator = await visitorOf('operator');
      const shelf = { id: 'axe-shelf', name: '確かめの棚', tagline: '画面を確かめるための物です。', body: 'この商品は、画面を確かめるために置いています。' };
      expect((await operator.post('/api/review/products', { ...shelf, status: 'listed' })).status).toBe(200);
      try {
        for (const prefix of ['', '/en']) {
          await page.goto(`${prefix}/products/${shelf.id}`, { waitUntil: 'networkidle' });
          await expect(page.locator('h1')).toHaveText(shelf.name);
          await checkScreen(page, `${prefix}/products/${shelf.id} ${width}`);
        }
      } finally {
        expect((await operator.post('/api/review/products', { ...shelf, status: 'draft' })).status).toBe(200);
      }
      // 取り消しをたずねる形
      await page.goto(`/requests/${id}`, { waitUntil: 'networkidle' });
      await page.locator('[data-request-cancel]').click();
      await expect(page.getByRole('button', { name: copy.site.hub.wants.cancelYes })).toBeVisible();
      await checkScreen(page, `1件（取り消しをたずねる形） ${width}`);
    });
  }

  // PC とモバイルの境のまわり（1023、1024、1280）でも、DESIGN005 で形を変えたページは横へはみ出さない。
  // 390、820、1440 は、上の検査と、design.live.spec.ts の入口の検査が見る。ハブ、頼んだ物、作られた物の1件は、fourth.live.spec.ts が 5 つの幅で見る
  for (const { width, height } of [
    { width: 1023, height: 768 },
    { width: 1024, height: 768 },
    { width: 1280, height: 720 },
  ]) {
    test(`幅${width}：横へのはみ出しが 0（入口、作られた物、商品、ログイン、作る、アカウント、ハブ。日本語と英語）`, async ({ page }) => {
      test.setTimeout(240_000);
      await page.setViewportSize({ width, height });
      const noOverflow = async (label: string) => {
        await scrollThrough(page);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), label).toBeLessThanOrEqual(0);
      };
      for (const path of ['/', '/en', '/made', '/en/made', '/made/lamp', '/en/made/lamp', '/products', '/en/products', '/login', '/en/login']) {
        await page.goto(path, { waitUntil: 'networkidle' });
        await noOverflow(`${path} ${width}（ログインなし）`);
      }
      // 棚の1つ。上の検査と同じく、運営が置く試しの物で、見たら棚から下ろす
      const operator = await visitorOf('operator');
      const shelf = { id: 'axe-shelf', name: '確かめの棚', tagline: '画面を確かめるための物です。', body: 'この商品は、画面を確かめるために置いています。' };
      expect((await operator.post('/api/review/products', { ...shelf, status: 'listed' })).status).toBe(200);
      try {
        for (const prefix of ['', '/en']) {
          await page.goto(`${prefix}/products/${shelf.id}`, { waitUntil: 'networkidle' });
          await expect(page.locator('h1')).toHaveText(shelf.name);
          await noOverflow(`${prefix}/products/${shelf.id} ${width}`);
        }
      } finally {
        expect((await operator.post('/api/review/products', { ...shelf, status: 'draft' })).status).toBe(200);
      }
      await signInAs(page, SOON_PEOPLE.member.login);
      for (const path of ['/en/home', '/en/requests', '/made', '/en/made', '/en/made/keypad-4', '/make', '/en/make', '/products', '/en/products', '/account', '/en/account']) {
        await page.goto(path, { waitUntil: 'networkidle' });
        await expect(page.locator('[data-dock]'), path).toBeVisible();
        await noOverflow(`${path} ${width}`);
      }
    });
  }

  // DESIGN005 の終わりの条件 4 を、形を変えたページの全部で見る（axe は上の検査）。止まる所の並びまでは、入口とハブを
  // design.live.spec.ts が、頼んだ物を「ログインした人の帯」が見る。ここは、どのページでも、Tab だけで中身の押せる物に全部行けること
  const SHELF = { id: 'axe-shelf', name: '確かめの棚', tagline: '画面を確かめるための物です。', body: 'この商品は、画面を確かめるために置いています。' };
  for (const { width, height } of [
    { width: 390, height: 844 },
    { width: 1440, height: 900 },
  ]) {
    test(`幅${width}：キーボードだけで、形を変えたページを全部たどれる。focus の印が見え、帯に隠れない`, async ({ page }) => {
      test.setTimeout(240_000);
      await page.setViewportSize({ width, height });
      for (const path of ['/', '/login']) {
        await page.goto(path, { waitUntil: 'networkidle' });
        await walk(page, `${path} ${width}（ログインなし）`);
      }
      // 棚の1つは、上の検査と同じく、運営が置く試しの物で、見たら棚から下ろす
      const operator = await visitorOf('operator');
      expect((await operator.post('/api/review/products', { ...SHELF, status: 'listed' })).status).toBe(200);
      try {
        await signInAs(page, SOON_PEOPLE.member.login);
        for (const path of ['/home', '/requests', `/requests/${id}`, '/make', '/made', '/made/lamp', '/products', `/products/${SHELF.id}`, '/account']) {
          await page.goto(path, { waitUntil: 'networkidle' });
          await expect(page.locator('[data-dock]'), path).toBeVisible();
          await walk(page, `${path.replace(id, ':id')} ${width}`);
        }
      } finally {
        expect((await operator.post('/api/review/products', { ...SHELF, status: 'draft' })).status).toBe(200);
      }
    });
  }

  // CLS は「ログインした人の帯」が、ほかの中のページで見る。動きを減らす設定は、入口とハブを design.live.spec.ts が、作られた物と頼んだ物を
  // 「ログインした人の帯」が見る。ここは、その残り（ログインの画面、棚の1つ、1件、作る、商品、アカウント）
  for (const { width, height } of WIDTHS) {
    test(`幅${width}：ログインの画面と棚の1つでも CLS が 0.1 未満。動きを減らす設定で、形を変えたページの何も動かない`, async ({ page }) => {
      test.setTimeout(180_000);
      await page.setViewportSize({ width, height });
      await watchCls(page);
      const steady = async (label: string) => {
        await page.evaluate(() => document.fonts.ready);
        await scrollThrough(page);
        const cls = await readCls(page);
        console.log(`D5-CLS width=${width} path=${label} cls=${cls.toFixed(4)}`);
        expect(cls, label).toBeLessThan(0.1);
      };
      const still = async (label: string) => {
        await page.evaluate(() => window.scrollTo(0, 600));
        expect(await page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === 'running').length), label).toBe(0);
      };
      for (const path of ['/login', '/en/login']) {
        await page.goto(path, { waitUntil: 'networkidle' });
        await steady(path);
      }
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/login', { waitUntil: 'networkidle' });
      await still('/login');
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      const operator = await visitorOf('operator');
      expect((await operator.post('/api/review/products', { ...SHELF, status: 'listed' })).status).toBe(200);
      try {
        await signInAs(page, SOON_PEOPLE.member.login);
        // 1回目は /home（サーバーが印を付ける）。そのあとは、端末の印で、読みこむ前から帯が出る（「ログインした人の帯」の CLS と同じ）
        await page.goto('/home', { waitUntil: 'networkidle' });
        for (const prefix of ['', '/en']) {
          await page.goto(`${prefix}/products/${SHELF.id}`, { waitUntil: 'networkidle' });
          await expect(page.locator('h1')).toHaveText(SHELF.name);
          await steady(`${prefix}/products/${SHELF.id}`);
        }
        await page.emulateMedia({ reducedMotion: 'reduce' });
        for (const path of ['/home', `/requests/${id}`, '/make', '/products', `/products/${SHELF.id}`, '/account']) {
          await page.goto(path, { waitUntil: 'networkidle' });
          await expect(page.locator('[data-dock]'), path).toBeVisible();
          await still(path.replace(id, ':id'));
        }
      } finally {
        expect((await operator.post('/api/review/products', { ...SHELF, status: 'draft' })).status).toBe(200);
      }
    });
  }

  test('入口：説明の1文と、書く欄の下の文は、太さ 400（暗い地の白い字は太く見えるが、太字ではない。SPEC の太さの決まり）', async ({ page }) => {
    for (const { width, height } of [
      { width: 390, height: 844 },
      { width: 1440, height: 900 },
    ]) {
      await page.setViewportSize({ width, height });
      await page.goto('/', { waitUntil: 'networkidle' });
      for (const selector of ['[data-hero] h1', '[data-hero] .entry-lead', '[data-hero] .studio-hint']) {
        const look = await page.locator(selector).evaluate((node) => ({ weight: getComputedStyle(node).fontWeight, shadow: getComputedStyle(node).textShadow }));
        console.log(`D5-WEIGHT width=${width} ${selector} weight=${look.weight} shadow=${look.shadow}`);
        expect(look.weight, `${selector} ${width}`).toBe('400');
        expect(look.shadow, `${selector} ${width}`).toBe('none');
      }
    }
  });

  test('運営の画面（返事の欄）：axe の serious と critical が 0', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInOperator(page);
    await page.goto('/admin/wants', { waitUntil: 'networkidle' });
    await expect(page.locator('[data-want-reply]').first()).toBeVisible();
    await checkScreen(page, '運営の欲しい物');
  });
});
