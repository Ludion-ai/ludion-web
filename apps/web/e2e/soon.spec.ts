// サイトの形の切り替え（SOON001）。SITE_MODE が "soon" のサーバーで流す（scripts/test-server.mjs）。
// - 運営でない人：準備中のページ、欲しい物の欄、決まりのページ、ログイン、退会だけ。ほかは / へ移すか 503
// - 運営：新しいサイトの中（ハブ、入口、作る、商品、運営の画面）
// - "live"（全員に出す）と "open"（今までのサイト）は、Worker を直に呼んで確かめる
// 欲しい物の欄（送る、400、429、表の列、一覧と CSV）は want.spec.ts

import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';
import { SOON_PEOPLE } from '../scripts/soon-fixture.mjs';
import { copy } from '../src/copy';
import { copyEn } from '../src/copy.en';
import { signupClosed, siteModeOf, soonVerdict } from '../worker/siteMode';
import { keepLocal, loginAs } from './soon-helpers';
import { ownOrigin, Visitor } from './visitor';

const WEB = join(import.meta.dirname, '..');
const WRANGLER = join(WEB, '../../node_modules/wrangler/bin/wrangler.js');
const PERSIST = process.env.LD_TEST_SOON_PERSIST_DIR!;
const FAKE_GITHUB = `http://localhost:${process.env.LD_TEST_GITHUB_PORT}`;

test.beforeEach(async ({ page }) => {
  await keepLocal(page);
});

/** 準備中のサーバーの D1 を直に読む。 */
function d1<T = Record<string, unknown>>(sql: string): T[] {
  const out = execFileSync(process.execPath, [WRANGLER, 'd1', 'execute', 'ludion-app', '--local', '--persist-to', PERSIST, '--json', '--command', sql], {
    cwd: WEB,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  return (JSON.parse(out) as { results: T[] }[])[0].results;
}

/** 前からいる人としてログインした訪問者。 */
async function visitorOf(person: keyof typeof SOON_PEOPLE) {
  const visitor = new Visitor();
  const back = await loginAs(visitor, SOON_PEOPLE[person].login);
  expect(back.status).toBe(302);
  expect(visitor.cookies.has('ld_session')).toBe(true);
  return visitor;
}

/** ブラウザを、その訪問者と同じセッションにする。 */
async function signIn(page: Page, visitor: Visitor) {
  await page.context().addCookies([{ name: 'ld_session', value: visitor.cookies.get('ld_session')!, url: ownOrigin() }]);
}

const html = async (visitor: Visitor, path: string) => {
  const response = await visitor.fetch(path);
  return { response, body: await response.text() };
};

// ---------------------------------------------------------------- 道の決まり（Worker の束縛を使わない所）

test.describe('道の決まり', () => {
  test('SITE_MODE：open、soon、live の3つ。値がない、知らない値は soon（閉じる側）', () => {
    expect(siteModeOf({ SITE_MODE: 'open' })).toBe('open');
    expect(siteModeOf({ SITE_MODE: 'soon' })).toBe('soon');
    expect(siteModeOf({ SITE_MODE: 'live' })).toBe('live');
    expect(siteModeOf({})).toBe('soon');
    expect(siteModeOf({ SITE_MODE: 'OPEN' })).toBe('soon');
    expect(siteModeOf({ SITE_MODE: '' })).toBe('soon');
  });

  test('通す道は一覧だけ。一覧にない道は、画面なら / へ、API なら 503', () => {
    for (const path of ['/', '/en', '/login', '/en/login', '/account', '/account/delete', '/privacy', '/about', '/terms', '/en/terms', '/admin', '/admin/wants', '/admin/products']) {
      expect(soonVerdict('GET', path), path).toBe('pass');
    }
    for (const path of ['/make', '/products', '/products/desk-clock', '/en/make', '/en/products', '/en/products/desk-clock', '/home', '/welcome', '/en/home', '/en/welcome', '/requests', `/requests/${'a'.repeat(32)}`, '/made', '/made/lamp', '/en/requests', '/en/made/lamp']) {
      expect(soonVerdict('GET', path), path).toBe('inside');
      expect(soonVerdict('GET', path, 'live'), path).toBe('inside');
    }
    for (const path of ['/p/abc', '/c/someone', '/new', '/signup', '/saved', '/account/saved', '/account/works', '/frame/abc', '/admin/review', '/oauth/authorize', '/en/p/abc']) {
      expect(soonVerdict('GET', path), path).toBe('redirect');
    }
    // 形の違う番号と名前は、中の道にしない（DESIGN003）
    for (const path of ['/requests/abc', '/requests/a/b', '/made/Lamp', '/made/a/b']) expect(soonVerdict('GET', path, 'live'), path).not.toBe('inside');
    // 一覧にない名前は、置いてあるファイル（書体、絵、robots.txt）かどうかを見て、なければ / へ移す
    for (const path of ['/unknown-page', '/products/UPPER', '/products/a/b', '/robots.txt']) {
      expect(soonVerdict('GET', path), path).toBe('static');
    }
    for (const [method, path] of [
      ['GET', '/api/works'],
      ['GET', '/api/v1'],
      ['POST', '/api/v1/works'],
      ['POST', '/mcp'],
      ['GET', '/mcp'],
      ['POST', '/oauth/register'],
      ['POST', '/oauth/token'],
      ['GET', '/.well-known/oauth-authorization-server'],
      ['GET', '/w/abc'],
      ['GET', '/p/abc/code'],
      ['POST', '/api/account/ai-keys'],
      ['GET', '/api/account/works'],
      ['GET', '/api/review/queue'],
      ['POST', '/api/review/wants'],
      ['GET', '/api/want'],
    ] as const) {
      expect(soonVerdict(method, path), `${method} ${path}`).toBe('unavailable');
    }
    for (const [method, path] of [
      ['GET', '/api/me'],
      ['POST', '/api/want'],
      ['GET', '/api/account'],
      ['POST', '/api/account/delete'],
      ['GET', '/api/review/wants'],
      ['GET', '/api/review/wants.csv'],
      ['GET', '/api/review/products'],
      ['POST', '/api/review/products'],
      // 自分の頼んだ物と、進み具合（DESIGN002）
      ['GET', '/api/account/wants'],
      ['DELETE', `/api/account/wants/${'a'.repeat(32)}`],
      ['POST', `/api/review/wants/${'a'.repeat(32)}/status`],
      ['GET', '/auth/github'],
      ['POST', '/auth/logout'],
    ] as const) {
      expect(soonVerdict(method, path), `${method} ${path}`).toBe('pass');
    }
    expect(soonVerdict('GET', '/llms.txt')).toBe('llms');
    // 進み具合の口は POST だけ。id の形が違えば閉じる
    expect(soonVerdict('GET', `/api/review/wants/${'a'.repeat(32)}/status`)).toBe('unavailable');
    expect(soonVerdict('POST', '/api/review/wants/abc/status')).toBe('unavailable');
  });

  test('新しい登録の道は、live のときだけ通す（DESIGN002）', () => {
    for (const [method, path] of [
      ['GET', '/signup'],
      ['GET', '/en/signup'],
      ['GET', '/auth/signup/pending'],
      ['POST', '/auth/signup/create'],
      ['GET', '/api/signup/handle-check'],
    ] as const) {
      expect(soonVerdict(method, path, 'live'), `live ${method} ${path}`).toBe('pass');
      expect(soonVerdict(method, path, 'soon'), `soon ${method} ${path}`).not.toBe('pass');
      expect(soonVerdict(method, path), `既定 ${method} ${path}`).not.toBe('pass');
    }
    expect(signupClosed({ SITE_MODE: 'soon' })).toBe(true);
    expect(signupClosed({})).toBe(true);
    expect(signupClosed({ SITE_MODE: 'live' })).toBe(false);
    expect(signupClosed({ SITE_MODE: 'open' })).toBe(false);
    // live でも、ほかの閉じた道は閉じたまま
    expect(soonVerdict('POST', '/api/signup/handle-check', 'live')).toBe('unavailable');
    expect(soonVerdict('GET', '/api/works', 'live')).toBe('unavailable');
    expect(soonVerdict('GET', '/new', 'live')).toBe('redirect');
  });
});

// ---------------------------------------------------------------- 運営でない人：準備中

test.describe('準備中（運営でない人）', () => {
  test('/ は準備中のページ。日本語と英語。キャッシュに置かない', async () => {
    const anonymous = new Visitor();
    const ja = await html(anonymous, '/');
    expect(ja.response.status).toBe(200);
    expect(ja.body).toContain('<html data-site="soon" lang="ja">');
    expect(ja.body).toContain(`<title>${copy.soon.pageTitle}</title>`);
    expect(ja.body).toContain('data-want');
    expect(ja.body).toContain(copy.soon.notice);
    expect(ja.body).not.toContain('data-landing');
    // 運営には別の中身を出すので、共有のキャッシュに置かない
    expect(ja.response.headers.get('Cache-Control')).toBe('private, no-store');

    const en = await html(anonymous, '/en');
    expect(en.response.status).toBe(200);
    expect(en.body).toContain('<html data-site="soon" lang="en">');
    expect(en.body).toContain(`<title>${copyEn.soon.pageTitle}</title>`);
    expect(en.body).toContain(copyEn.soon.notice);
    expect(en.response.headers.get('Cache-Control')).toBe('private, no-store');
  });

  test('作品の道と、中の道は / へ移す（英語は /en へ）', async () => {
    const anonymous = new Visitor();
    for (const path of ['/p/seed-trail-guide', '/c/someone', '/new', '/signup', '/saved', '/account/saved', '/frame/seed-trail-guide', '/admin/review', '/make', '/products', '/products/desk-clock', '/no-such-page', '/products/UPPER']) {
      const response = await anonymous.fetch(path);
      expect(response.status, path).toBe(302);
      expect(response.headers.get('location'), path).toBe('/');
    }
    for (const path of ['/en/p/seed-trail-guide', '/en/make', '/en/products']) {
      const response = await anonymous.fetch(path);
      expect(response.status, path).toBe(302);
      expect(response.headers.get('location'), path).toBe('/en');
    }
  });

  test('API と MCP は 503（準備中と分かる JSON）', async () => {
    const anonymous = new Visitor();
    for (const [method, path] of [
      ['GET', '/api/works'],
      ['GET', '/api/v1'],
      ['GET', '/api/v1/works'],
      ['POST', '/api/v1/works'],
      ['POST', '/mcp'],
      ['POST', '/oauth/register'],
      ['GET', '/.well-known/oauth-authorization-server'],
      ['GET', '/w/seed-trail-guide'],
      ['GET', '/p/seed-trail-guide/code'],
    ] as const) {
      const response = await anonymous.fetch(path, { method });
      expect(response.status, `${method} ${path}`).toBe(503);
      expect(((await response.json()) as { error: string }).error, `${method} ${path}`).toBe('site_preparing');
    }
  });

  test('決まりのページ、ログインの画面、llms.txt、robots.txt、sitemap は開く。sitemap は / だけ', async () => {
    const anonymous = new Visitor();
    for (const path of ['/login', '/privacy', '/about', '/terms', '/en/privacy', '/robots.txt']) {
      expect((await anonymous.fetch(path)).status, path).toBe(200);
    }
    const llms = await html(anonymous, '/llms.txt');
    expect(llms.response.status).toBe(200);
    // 使い方は書かず、閉じていることだけを書く
    expect(llms.body).toContain('503');
    expect(llms.body).not.toContain('Authorization');
    const sitemap = await html(anonymous, '/sitemap.xml');
    expect(sitemap.response.status).toBe(200);
    // / と /en の2つだけ
    expect(sitemap.body.match(/<loc>[^<]*<\/loc>/g)?.map((loc) => new URL(loc.slice(5, -6)).pathname).sort()).toEqual(['/', '/en']);
    expect(sitemap.body).not.toContain('/p/');
  });

  test('決まりのページは、運営にも、ほかの人にも、同じ HTML（共有のキャッシュに置くので、人で変えない）', async () => {
    const anonymous = new Visitor();
    const operator = await visitorOf('operator');
    for (const path of ['/privacy', '/about', '/terms', '/en/privacy', '/en/about', '/en/terms']) {
      const seenByAnyone = await html(anonymous, path);
      const seenByOperator = await html(operator, path);
      expect(seenByAnyone.body, path).toContain('data-site="soon"');
      expect(seenByOperator.body, path).toBe(seenByAnyone.body);
    }
    // 人で変わる画面（ログイン、アカウント）は、キャッシュに置かない
    for (const path of ['/login', '/account']) {
      expect((await operator.fetch(path)).headers.get('Cache-Control'), path).toBe('private, no-store');
    }
  });

  test('本番に出したあとの確かめ（.github/workflows/deploy.yml）が見る物が、準備中のサーバーにある', async () => {
    const workflow = readFileSync(join(WEB, '../../.github/workflows/deploy.yml'), 'utf8');
    // 形は wrangler.jsonc から1行で読む。読み方が壊れると、出したあとの確かめが落ちる
    expect(workflow).toContain(`mode=$(grep -o '"SITE_MODE": *"[a-z]*"' apps/web/wrangler.jsonc | grep -o '"[a-z]*"$' | tr -d '"')`);
    const modes = readFileSync(join(WEB, 'wrangler.jsonc'), 'utf8').match(/"SITE_MODE": *"[a-z]*"/g);
    expect(modes).toEqual(['"SITE_MODE": "soon"']);
    const anonymous = new Visitor();
    expect(workflow).toContain(`check https://ludion.ai/ 'data-site="soon"'`);
    expect((await html(anonymous, '/')).body).toContain('data-site="soon"');
    expect(workflow).toContain("check https://ludion.ai/login '<title>ログイン'");
    expect((await html(anonymous, '/login')).body).toContain('<title>ログイン');
    expect((await anonymous.fetch('/api/works')).status).toBe(503);
  });

  test('新しい登録は止まる。行も増えない', async () => {
    const before = d1<{ n: number }>('SELECT COUNT(*) AS n FROM users')[0].n;
    const newcomer = new Visitor();
    const back = await loginAs(newcomer, 'soon-newcomer');
    expect(back.status).toBe(302);
    expect(back.headers.get('location')).toContain('error=signup_closed');
    expect(newcomer.cookies.has('ld_session')).toBe(false);
    expect(((await newcomer.me()) as { user: unknown }).user).toBeNull();
    // 名前を決めて作る道（/auth/signup/…）と、登録の画面も閉じる
    expect((await newcomer.post('/auth/signup/create', { handle: 'soon_newcomer' })).status).toBe(503);
    expect((await newcomer.fetch('/signup')).status).toBe(302);
    expect(d1<{ n: number }>('SELECT COUNT(*) AS n FROM users')[0].n).toBe(before);
  });

  test('ログインの画面は、新しい登録が止まっていることを知らせる', async ({ page }) => {
    await page.goto('/login?error=signup_closed');
    await expect(page.getByText(copy.login.signupClosed)).toBeVisible();
  });

  test('前からいる人はログインできる。見えるのは準備中のままで、中と運営の画面は開かない', async () => {
    const member = await visitorOf('member');
    const me = (await member.me()) as { user: { handle: string } | null };
    expect(me.user?.handle).toBe(SOON_PEOPLE.member.handle);
    expect((await member.fetch('/account')).status).toBe(200);
    expect((await member.fetch('/api/account')).status).toBe(200);

    const home = await html(member, '/');
    expect(home.body).toContain('<html data-site="soon" lang="ja">');
    expect(home.body).not.toContain('data-landing');
    for (const path of ['/make', '/products']) expect((await member.fetch(path)).status, path).toBe(302);
    for (const path of ['/admin', '/admin/wants', '/admin/products', '/api/review/wants', '/api/review/wants.csv', '/api/review/products']) {
      expect((await member.fetch(path)).status, path).toBe(404);
    }
    expect((await member.post('/api/review/products', { id: 'x', name: 'x' })).status).toBe(404);
    // AI の鍵と作品の一覧は閉じている
    expect((await member.fetch('/api/account/works')).status).toBe(503);
    expect((await member.post('/api/account/ai-keys', {})).status).toBe(503);
  });

  test('退会できる（API）。人の行が消える', async () => {
    const leaver = await visitorOf('leaver');
    expect(d1(`SELECT id FROM users WHERE handle = '${SOON_PEOPLE.leaver.handle}'`)).toHaveLength(1);
    expect((await leaver.post('/api/account/delete')).status).toBe(204);
    expect(d1(`SELECT id FROM users WHERE handle = '${SOON_PEOPLE.leaver.handle}'`)).toHaveLength(0);
    expect(((await leaver.me()) as { user: unknown }).user).toBeNull();
  });

  test('退会できる（画面）。準備中のページから、アカウント、退会へ進める', async ({ page }) => {
    await signIn(page, await visitorOf('pageLeaver'));
    await page.goto('/');
    await page.locator('[data-soon-notice]').getByRole('link', { name: copy.soon.accountLink }).click();
    await expect(page).toHaveURL(/\/account$/);
    await page.goto('/account/delete');
    await page.getByRole('button', { name: copy.account.remove.confirm }).click();
    await expect.poll(() => d1(`SELECT id FROM users WHERE handle = '${SOON_PEOPLE.pageLeaver.handle}'`).length).toBe(0);
  });
});

// ---------------------------------------------------------------- 運営：新しいサイトの中（欲しい物の一覧と CSV は want.spec.ts）

test.describe('運営', () => {
  test('運営には新しいサイトが見える：ハブ、入口、作る、商品、運営の画面', async ({ page }) => {
    const operator = await visitorOf('operator');
    // ログインした人の / は、ハブへ移る（DESIGN002）。入口は /welcome で読める
    const root = await operator.fetch('/');
    expect(root.status).toBe(302);
    expect(root.headers.get('location')).toBe('/home');
    expect(root.headers.get('Cache-Control')).toBe('private, no-store');
    expect((await operator.fetch('/en')).headers.get('location')).toBe('/en/home');
    const hub = await html(operator, '/home');
    expect(hub.response.status).toBe(200);
    // 本人だけのページには、ログインした人の印が付く（帯を、読みこむ前から出すため。DESIGN003）
    expect(hub.body).toContain('<html data-site="inside" data-signed="1" lang="ja">');
    expect(hub.body).toContain('data-hub');
    expect(hub.body).toContain(`<title>${copy.site.hub.pageTitle}</title>`);
    // ハブの HTML に、その人の物を入れない（名前も、頼んだ物も、載った後に API で読む）
    expect(hub.body).not.toContain(SOON_PEOPLE.operator.handle);
    const home = await html(operator, '/welcome');
    expect(home.response.status).toBe(200);
    expect(home.body).toContain('<html data-site="inside" lang="ja">');
    expect(home.body).toContain('data-landing');
    expect(home.body).toContain(`<title>${copy.site.landing.pageTitle}</title>`);
    expect(home.response.headers.get('Cache-Control')).toBe('private, no-store');
    for (const path of ['/home', '/welcome', '/make', '/products', '/admin', '/admin/wants', '/admin/products', '/en/home', '/en/welcome', '/en/make', '/en/products']) {
      const { response, body } = await html(operator, path);
      expect(response.status, path).toBe(200);
      expect(body, path).toContain('data-site="inside"');
      // 運営だけに出す中身を、共有のキャッシュに置かない
      expect(response.headers.get('Cache-Control'), path).toBe('private, no-store');
    }
    // 中でも、作品の道と API は閉じたまま
    expect((await operator.fetch('/p/seed-trail-guide')).status).toBe(302);
    expect((await operator.fetch('/api/works')).status).toBe(503);

    await signIn(page, operator);
    await page.goto('/');
    await expect(page).toHaveURL(/\/home$/);
    await expect(page.locator('[data-hub] h1')).toBeVisible();
    // 主な動作は1つ：欄に書いて送ると、その文を持って作る場所へ
    const composer = page.locator('[data-hub] [data-composer]').first();
    await composer.getByRole('textbox').fill('机の上の小さな明かり');
    await composer.getByRole('button', { name: copy.site.landing.start }).click();
    await expect(page).toHaveURL(/\/make$/);
    await expect(page.locator('[data-make] h1')).toBeVisible();
    await expect(page.locator('[data-make] textarea[name="want"]')).toHaveValue('机の上の小さな明かり');
    await page.getByRole('navigation').getByRole('link', { name: copy.site.nav.products }).click();
    await expect(page).toHaveURL(/\/products$/);
    await expect(page.locator('[data-products]')).toBeVisible();
    await page.locator('[data-ops-link]').click();
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.locator('[data-site-mode]')).toHaveAttribute('data-site-mode', 'soon');
  });

  test('作る場所：1つずつ聞いて、確かめてから送る。控えは、この端末にだけ残る', async ({ page }) => {
    const mark = `soon-make-${Date.now()}`;
    const text = copy.site.make;
    const form = copy.soon.want;
    const carrying: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes(mark) || (request.postData() ?? '').includes(mark)) carrying.push(`${request.method()} ${new URL(request.url()).pathname}`);
    });
    await signIn(page, await visitorOf('operator'));
    await page.goto('/make');
    const make = page.locator('[data-make]');
    const next = make.getByRole('button', { name: text.next });

    // 1：欲しい物。空のままでは進まない。主な動作のボタンは1つ
    await expect(make).toHaveAttribute('data-step', 'want');
    await expect(make.locator('[data-progress]')).toHaveText(text.progress(1, 4));
    await expect(make.locator('button[type="submit"]')).toHaveCount(1);
    // 注文にならないことは、送る段（4）で1回だけ言う（DESIGN006）
    await expect(make.locator('[data-make-note]')).toHaveCount(0);
    await next.click();
    await expect(make.getByRole('alert')).toHaveText(form.errors.want);
    await make.getByLabel(form.want).fill(`${mark} 犬の首輪の灯り`);
    await next.click();

    // 2：今はどうしているか（選ばなくても進める）。題へフォーカスが移る
    await expect(make).toHaveAttribute('data-step', 'now');
    await expect(make.getByRole('heading', { level: 1 })).toBeFocused();
    await make.getByRole('radio', { name: form.nowDoingOptions.substitute }).check();
    await make.getByLabel(form.why).fill('夜の散歩で見えない');
    // 戻っても、書いたものは残る
    await make.getByRole('button', { name: text.back }).click();
    await expect(make.getByLabel(form.want)).toHaveValue(`${mark} 犬の首輪の灯り`);
    await next.click();
    await expect(make.getByRole('radio', { name: form.nowDoingOptions.substitute })).toBeChecked();
    await next.click();

    // 3：値段。数字でなければ、その場で知らせる
    await expect(make).toHaveAttribute('data-step', 'price');
    await make.getByLabel(form.price).fill('たくさん');
    await next.click();
    await expect(make.getByRole('alert')).toHaveText(form.errors.price);
    await make.getByLabel(form.price).fill('3,500');
    await make.getByLabel(form.x).fill('@make_person');
    await next.click();

    // 4：確かめる。ここまで、何も送っていない
    await expect(make).toHaveAttribute('data-step', 'confirm');
    expect(d1(`SELECT id FROM wants WHERE want LIKE '${mark}%'`)).toHaveLength(0);
    const summary = make.locator('[data-summary]');
    await expect(summary).toContainText(`${mark} 犬の首輪の灯り`);
    await expect(summary).toContainText(form.nowDoingOptions.substitute);
    await expect(summary).toContainText('夜の散歩で見えない');
    await expect(summary).toContainText(copy.wants.yen(3500));
    await expect(summary).toContainText('@make_person');
    await expect(make.locator('[data-make-note]')).toContainText(text.note);
    await make.getByRole('button', { name: form.submit }).click();

    // 送った後：お礼と、この端末の控え。主な動作は「商品を見る」
    await expect(make).toHaveAttribute('data-step', 'done');
    await expect(make.getByRole('status')).toHaveText(form.thanks);
    await expect(make.getByRole('link', { name: text.done.seeProducts })).toHaveAttribute('href', '/products');
    const rows = d1<Record<string, unknown>>(`SELECT * FROM wants WHERE want LIKE '${mark}%'`);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ want: `${mark} 犬の首輪の灯り`, why: '夜の散歩で見えない', now_doing: 'substitute', price_yen: 3500, x_handle: 'make_person', lang: 'ja' });
    // 中に入れる人がログインして送った物には、その人の id だけが付く（12/14 の CEO の決定。DESIGN002）。名前は、ほかの列に入らない
    const { user_id: owner, ...rest } = rows[0];
    expect(owner).toBe(`soon-user-${SOON_PEOPLE.operator.handle}`);
    expect(JSON.stringify(rest)).not.toContain(SOON_PEOPLE.operator.handle);
    // 中身を持った要求は、POST /api/want の1つだけ（URL にも、ほかの所にも出さない）
    expect(carrying).toEqual(['POST /api/want']);

    // 控えは読み直しても残る（この端末のブラウザの中）。Worker の HTML には入っていない
    await page.reload();
    const record = page.locator('[data-sent]');
    await expect(record.locator('[data-sent-item]').first()).toContainText(`${mark} 犬の首輪の灯り`);
    await expect(record.locator('[data-sent-item]').first()).toContainText(copy.wants.yen(3500));
    expect(await (await page.request.get('/make')).text()).not.toContain(mark);
    // 消せる
    await record.getByRole('button', { name: text.sent.clear }).click();
    await expect(page.locator('[data-sent]')).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('ld-sent-wants'))).toBeNull();
    // サーバーの行は、そのまま（控えを消しても、送った物は取り消さない）
    expect(d1(`SELECT id FROM wants WHERE want LIKE '${mark}%'`)).toHaveLength(1);
  });

  test('作る場所（英語）：英語で聞き、言語は en で置く', async ({ page }) => {
    const mark = `soon-make-en-${Date.now()}`;
    const text = copyEn.site.make;
    await signIn(page, await visitorOf('operator'));
    await page.goto('/en/make');
    const make = page.locator('[data-make]');
    await make.getByLabel(copyEn.soon.want.want).fill(`${mark} a tiny desk clock`);
    for (let step = 0; step < 3; step += 1) await make.getByRole('button', { name: text.next }).click();
    await expect(make.locator('[data-summary]')).toContainText(text.none);
    await make.getByRole('button', { name: copyEn.soon.want.submit }).click();
    await expect(make.getByRole('status')).toHaveText(copyEn.soon.want.thanks);
    expect(d1<Record<string, unknown>>(`SELECT * FROM wants WHERE want LIKE '${mark}%'`)[0]).toMatchObject({ lang: 'en', why: null, now_doing: null, price_yen: null, x_handle: null });
  });

  test('準備中のページから、アカウント、ログインと進むと、運営は新しいサイトに入る', async ({ page }) => {
    await page.context().addCookies([{ name: 'fake_user', value: SOON_PEOPLE.operator.login, url: FAKE_GITHUB }]);
    await page.goto('/');
    await expect(page.locator('[data-want]')).toBeVisible();
    await expect(page.locator('[data-landing]')).toHaveCount(0);
    await page.getByRole('contentinfo').getByRole('link', { name: copy.soon.account }).click();
    await expect(page).toHaveURL(/\/login\?next=/);
    await page.getByRole('link', { name: copy.login.github }).click();
    await expect(page).toHaveURL(/\/account$/);
    // アカウントのページも、運営には新しいサイトの骨組みで出る。ログインしたので、道は「ログインした人の帯」に出る（DESIGN003）
    await expect(page.getByRole('navigation', { name: copy.site.nav.dock }).getByRole('link', { name: copy.site.nav.make })).toBeVisible();
    await page.getByRole('link', { name: copy.brand }).first().click();
    await expect(page).toHaveURL(/\/home$/);
    await expect(page.locator('[data-hub] h1')).toBeVisible();
    await expect(page.locator('[data-want]')).toHaveCount(0);
  });

  test('運営の画面から商品を置く：棚、LP、運営の入口の数に出る', async ({ page }) => {
    const operator = await visitorOf('operator');
    const id = `e2e-form-${Date.now()}`;
    const text = copy.site.ops.form;
    await signIn(page, operator);
    await page.goto('/admin/products');
    const form = page.locator('[data-product-form="new"]');
    await form.getByLabel(text.id).fill(id);
    await form.getByLabel(text.name, { exact: true }).fill('画面から置いた時計');
    await form.getByLabel(text.tagline, { exact: true }).fill('机の上で時を知る');
    await form.getByLabel(text.price).fill('6200');
    await form.getByLabel(text.nameEn).fill('A clock placed from the page');
    await form.getByRole('checkbox', { name: text.listed }).check();
    await form.getByRole('button', { name: text.save }).click();
    await expect(page.locator(`[data-product-row="${id}"]`)).toContainText('画面から置いた時計');
    await expect(page.locator(`[data-product-row="${id}"]`)).toContainText(text.listedMark);
    expect(d1<Record<string, unknown>>(`SELECT * FROM products WHERE id = '${id}'`)[0]).toMatchObject({ name: '画面から置いた時計', tagline: '机の上で時を知る', price_yen: 6200, name_en: 'A clock placed from the page', status: 'listed' });

    try {
      // 棚と、LP の「棚にある物」
      await page.goto('/products');
      await expect(page.locator(`[data-product="${id}"]`)).toContainText('画面から置いた時計');
      await expect(page.locator(`[data-product="${id}"]`)).toContainText(copy.site.products.price(6200));
      const listed = d1<{ id: string }>(`SELECT id FROM products WHERE status = 'listed' ORDER BY sort, id`).map((row) => row.id);
      // 入口（/welcome）に、棚が出る
      await page.goto('/welcome');
      const shelf = page.locator('[data-landing] [data-shelf]');
      await expect(shelf.getByRole('link', { name: copy.site.landing.shelf.all })).toHaveAttribute('href', '/products');
      // 出すのは、棚の先頭の3つまで
      await expect(shelf.locator('li')).toHaveCount(Math.min(3, listed.length));
      if (listed.indexOf(id) < 3) await expect(shelf).toContainText('画面から置いた時計');
      // ハブ（/ から移る）には、棚を並べない（DESIGN006。行き先の「商品」にある）
      await page.goto('/');
      await expect(page.locator('[data-hub]')).toBeVisible();
      await expect(page.locator('[data-hub] [data-shelf]')).toHaveCount(0);
      // 運営の入口の数
      const counts = d1<{ wants: number; listed: number; drafts: number }>(
        `SELECT (SELECT COUNT(*) FROM wants) AS wants, (SELECT COUNT(*) FROM products WHERE status = 'listed') AS listed, (SELECT COUNT(*) FROM products WHERE status <> 'listed') AS drafts`,
      )[0];
      await page.goto('/admin');
      await expect(page.locator('[data-count="products"]')).toHaveText(copy.site.ops.counts.products(counts.listed, counts.drafts));
      await expect(page.locator('[data-count="wants"]')).toHaveText(copy.site.ops.counts.wants(counts.wants));
    } finally {
      // ほかのテストと絵のために、棚から下ろしておく（行は消さない）
      expect((await operator.post('/api/review/products', { id, name: '画面から置いた時計', status: 'draft' })).status).toBe(200);
    }
    await page.goto('/welcome');
    await expect(page.locator('[data-landing]')).toBeVisible();
    await expect(page.locator('[data-landing]')).not.toContainText('画面から置いた時計');
  });

  test('商品の棚：運営が置いたものだけが並ぶ。下書きは見えない。英語は英語の名前', async ({ page }) => {
    const operator = await visitorOf('operator');
    const id = `e2e-lamp-${Date.now()}`;
    const draft = { id, name: '試しの照明', tagline: '机の上を照らす', body: '1行目\n\n2行目 <b>太字ではない</b>', price_yen: 4800, name_en: 'Trial lamp', tagline_en: 'Lights your desk', body_en: 'Line one', status: 'draft', sort: 1 };

    // 形の違うものは 400。ほかのサイトからは通さない
    expect((await operator.post('/api/review/products', { ...draft, id: 'Bad Id' })).status).toBe(400);
    expect((await operator.post('/api/review/products', { ...draft, name: '' })).status).toBe(400);
    expect((await operator.post('/api/review/products', { ...draft, price_yen: -5 })).status).toBe(400);
    expect((await operator.post('/api/review/products', draft, 'https://example.com')).status).toBe(403);

    expect((await operator.post('/api/review/products', draft)).status).toBe(200);
    expect((await html(operator, '/products')).body).not.toContain(id);
    expect((await operator.fetch(`/products/${id}`)).status).toBe(404);
    const all = (await (await operator.fetch('/api/review/products')).json()) as { products: { id: string; status: string }[] };
    expect(all.products.find((product) => product.id === id)?.status).toBe('draft');

    expect((await operator.post('/api/review/products', { ...draft, status: 'listed' })).status).toBe(200);
    const shelf = await html(operator, '/products');
    expect(shelf.body).toContain(`/products/${id}`);
    expect(shelf.body).toContain('試しの照明');
    const english = await html(operator, `/en/products/${id}`);
    expect(english.response.status).toBe(200);
    expect(english.body).toContain('Trial lamp');

    await signIn(page, operator);
    await page.goto(`/products/${id}`);
    await expect(page.locator('[data-product-page] h1')).toHaveText('試しの照明');
    // まだ買えないことを、はっきり書く。注文や支払いのボタンはない
    await expect(page.locator('[data-not-yet]')).toBeVisible();
    await expect(page.locator('[data-product-page] b')).toHaveCount(0);
    await expect(page.locator('[data-product-page]')).toContainText('<b>太字ではない</b>');

    // 運営の画面で棚から下ろす（消すボタンはない）
    await page.goto('/admin/products');
    const row = page.locator(`[data-product-row="${id}"]`);
    await row.getByRole('button', { name: copy.site.ops.form.edit }).click();
    await row.getByRole('checkbox').uncheck();
    await row.getByRole('button', { name: copy.site.ops.form.save }).click();
    await expect(row.getByRole('status')).toHaveText(copy.site.ops.form.saved);
    expect(d1<{ status: string }>(`SELECT status FROM products WHERE id = '${id}'`)[0].status).toBe('draft');
    expect((await operator.fetch(`/products/${id}`)).status).toBe(404);
  });

  test('商品の表に、人や注文につながる列はない', () => {
    const columns = d1<{ name: string }>('PRAGMA table_info(products)').map(({ name }) => name);
    expect(columns).toEqual(['id', 'name', 'tagline', 'body', 'price_yen', 'name_en', 'tagline_en', 'body_en', 'status', 'sort', 'created_day', 'updated_day']);
  });
});

// ---------------------------------------------------------------- live と open（Worker を直に呼ぶ）

test.describe('見た目の決まり（準備中のページと、新しいサイトの中）', () => {
  /** axe-core の critical と serious、横へのはみ出し、h1 の数を確かめる。 */
  async function check(page: Page, path: string, width: number) {
    await page.goto(path);
    await expect(page.locator('h1'), `${width} ${path}`).toHaveCount(1);
    const { violations } = await new AxeBuilder({ page }).analyze();
    const blocking = violations
      .filter((v) => v.impact === 'critical' || v.impact === 'serious')
      .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
    expect(blocking, `${width} ${path}`).toEqual([]);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${width} ${path}`).toBeLessThanOrEqual(0);
  }

  for (const { width, height } of [
    { width: 390, height: 844 },
    { width: 1440, height: 900 },
  ]) {
    test(`幅${width}：準備中のページ、ログイン、決まりのページ`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      for (const path of ['/', '/en', '/login', '/privacy']) await check(page, path, width);
    });

    test(`幅${width}：新しいサイトの中（ハブ、入口、作る、商品、運営の画面、アカウント）`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await signIn(page, await visitorOf('operator'));
      for (const path of ['/', '/en', '/welcome', '/en/welcome', '/make', '/en/make', '/products', '/admin', '/admin/wants', '/admin/products', '/account']) {
        await check(page, path, width);
      }
    });
  }
});

test.describe('live（全員に出す）と open（今までのサイト）', () => {
  async function loadApp() {
    const server = await createServer({
      root: WEB,
      configFile: false,
      logLevel: 'silent',
      appType: 'custom',
      server: { middlewareMode: true, hmr: false, watch: null },
      plugins: [
        {
          name: 'stub-virtual',
          enforce: 'pre',
          resolveId: (id: string) => (id.startsWith('virtual:ludion/') ? `\0${id}` : undefined),
          load: (id: string) => (id.startsWith('\0virtual:ludion/') ? 'export default ""; export const renderApp = async () => new ReadableStream({ start(controller) { controller.close(); } });' : undefined),
        },
      ],
    });
    const { app } = (await server.ssrLoadModule('/worker/app.ts')) as { app: { request: (path: string, init: RequestInit, env: unknown) => Promise<Response> } };
    return { app, close: () => server.close() };
  }

  /** だれもログインしていない。D1 は空の答えだけを返す。 */
  const envOf = (mode: string) => {
    const statement = { bind: () => statement, first: async () => null, all: async () => ({ results: [] }), run: async () => ({ meta: { changes: 0 } }) };
    return {
      SITE_MODE: mode,
      DB: { prepare: () => statement, batch: async (statements: unknown[]) => statements.map(() => ({ results: [] })) },
      ASSETS: { fetch: async () => new Response('<html lang="ja"><head><title>x</title></head><body><div id="root"></div></body></html>', { headers: { 'Content-Type': 'text/html' } }) },
    };
  };

  test('live：ログインしていない人にも新しいサイトが出る。運営の画面と作品の道は閉じたまま', async () => {
    const { app, close } = await loadApp();
    try {
      const env = envOf('live');
      const home = await app.request('/', {}, env);
      expect(home.status).toBe(200);
      // 入口には、ログインしていない人の印が付く（帯を出さないため。DESIGN003）
      expect(await home.text()).toContain('<html data-site="inside" data-anon lang="ja">');
      // ログインした人はハブへ移すので、/ は人で変わる。共有のキャッシュに置かない（DESIGN002）
      expect(home.headers.get('Cache-Control')).toBe('private, no-store');
      for (const path of ['/make', '/products', '/en/make', '/en/products', '/welcome', '/en/welcome', '/signup', '/en/signup']) expect((await app.request(path, {}, env)).status, path).toBe(200);
      // ハブは、ログインしていない人には出さない。ログインの画面へ送る
      const hub = await app.request('/home', {}, env);
      expect(hub.status).toBe(302);
      expect(hub.headers.get('location')).toBe('/login?next=%2Fhome');
      expect(hub.headers.get('Cache-Control')).toBe('private, no-store');
      expect((await app.request('/en/home', {}, env)).headers.get('location')).toBe('/en/login?next=%2Fen%2Fhome');
      for (const path of ['/admin', '/admin/wants', '/admin/products', '/products/none']) expect((await app.request(path, {}, env)).status, path).toBe(404);
      expect((await app.request('/p/abc', {}, env)).status).toBe(302);
      expect((await app.request('/api/works', {}, env)).status).toBe(503);
      expect((await app.request('/api/review/products', {}, env)).status).toBe(404);
      const sitemap = await (await app.request('/sitemap.xml', {}, env)).text();
      for (const path of ['/make', '/products', '/en/make']) expect(sitemap, path).toContain(`${path}</loc>`);
      expect(sitemap).not.toContain('/p/');
    } finally {
      await close();
    }
  });

  test('soon：ログインしていない人には、中の道を / へ移す', async () => {
    const { app, close } = await loadApp();
    try {
      const env = envOf('soon');
      const home = await app.request('/', {}, env);
      expect(await home.text()).toContain('<html data-site="soon" lang="ja">');
      const make = await app.request('/make', {}, env);
      expect(make.status).toBe(302);
      expect(make.headers.get('location')).toBe('/');
      // ハブ、入口の写し、新しい登録の画面も、準備中は / へ
      for (const path of ['/home', '/welcome', '/signup']) expect((await app.request(path, {}, env)).headers.get('location'), path).toBe('/');
      // 値がないときも soon
      expect((await app.request('/en/products', {}, { ...env, SITE_MODE: undefined })).headers.get('location')).toBe('/en');
    } finally {
      await close();
    }
  });

  test('open：新しいサイトの道はない（404）。欲しい物の口もない', async () => {
    const { app, close } = await loadApp();
    try {
      const env = envOf('open');
      for (const path of ['/make', '/products', '/products/abc', '/admin', '/admin/wants', '/admin/products', '/home', '/welcome', '/en/home']) expect((await app.request(path, {}, env)).status, path).toBe(404);
      const want = await app.request('/api/want', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'http://localhost' }, body: JSON.stringify({ want: 'x' }) }, env);
      expect(want.status).toBe(404);
      // 今までのサイトの HTML には、しるしを付けない（前と同じ中身のまま）
      const login = await (await app.request('/login', {}, env)).text();
      expect(login).toContain('<html lang="ja">');
      expect(login).not.toContain('data-site');
    } finally {
      await close();
    }
  });
});
