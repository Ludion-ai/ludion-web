// サイトの形の切り替え（SOON001）。SITE_MODE が "soon" のサーバーで流す（scripts/test-server.mjs）。
// - 運営でない人：準備中のページ、欲しい物の欄、決まりのページ、ログイン、退会だけ。ほかは / へ移すか 503
// - 運営：新しいサイトの中（LP、作る、商品、運営の画面）
// - "live"（全員に出す）と "open"（今までのサイト）は、Worker を直に呼んで確かめる

import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { createServer } from 'vite';
import { SOON_PEOPLE } from '../scripts/soon-fixture.mjs';
import { copy } from '../src/copy';
import { copyEn } from '../src/copy.en';
import { WANT_LIMITS_TEXT } from '../src/lib/want';
import { siteModeOf, soonVerdict } from '../worker/siteMode';
import { ownOrigin, Visitor } from './visitor';

const WEB = join(import.meta.dirname, '..');
const WRANGLER = join(WEB, '../../node_modules/wrangler/bin/wrangler.js');
const PERSIST = process.env.LD_TEST_SOON_PERSIST_DIR!;
/** 欲しい物の表の列（migrations/0011_wants.sql、worker/want.ts の WANT_COLUMNS と同じ）。 */
const WANT_COLUMNS = ['id', 'want', 'why', 'now_doing', 'price_yen', 'x_handle', 'lang', 'created_day'];

/** 準備中のサーバーの D1 を直に読む。 */
function d1<T = Record<string, unknown>>(sql: string): T[] {
  const out = execFileSync(process.execPath, [WRANGLER, 'd1', 'execute', 'ludion-app', '--local', '--persist-to', PERSIST, '--json', '--command', sql], {
    cwd: WEB,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  return (JSON.parse(out) as { results: T[] }[])[0].results;
}

/**
 * GitHub のログインを最後まで通す（偽の GitHub）。戻り先がこのテストのサーバーであることを確かめてから開く
 * （wrangler dev が URL を本番の名前に書き換えていたら、ここで止める。本番へは要求を出さない）。
 */
async function loginAs(visitor: Visitor, login: string) {
  const start = await visitor.fetch('/auth/github?next=/');
  const authorize = new URL(start.headers.get('location')!);
  expect(new URL(authorize.searchParams.get('redirect_uri')!).origin).toBe(ownOrigin());
  authorize.searchParams.set('login_as', login);
  const back = await fetch(authorize, { redirect: 'manual' });
  const callback = new URL(back.headers.get('location')!);
  expect(callback.origin).toBe(ownOrigin());
  return visitor.fetch(callback.pathname + callback.search);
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

const sendWant = (body: unknown, headers: Record<string, string> = {}) =>
  fetch(new URL('/api/want', ownOrigin()), { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: ownOrigin(), ...headers }, body: JSON.stringify(body) });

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
    for (const path of ['/make', '/products', '/products/desk-clock', '/en/make', '/en/products', '/en/products/desk-clock']) {
      expect(soonVerdict('GET', path), path).toBe('inside');
    }
    for (const path of ['/p/abc', '/c/someone', '/new', '/signup', '/saved', '/account/saved', '/account/works', '/frame/abc', '/admin/review', '/oauth/authorize', '/en/p/abc']) {
      expect(soonVerdict('GET', path), path).toBe('redirect');
    }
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
      ['GET', '/auth/github'],
      ['POST', '/auth/logout'],
    ] as const) {
      expect(soonVerdict(method, path), `${method} ${path}`).toBe('pass');
    }
    expect(soonVerdict('GET', '/llms.txt')).toBe('llms');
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

// ---------------------------------------------------------------- 欲しい物

test.describe('欲しい物の欄', () => {
  test('表の列は決めたものだけ。メール、IP、UA、名前、users.id の列はない', () => {
    const columns = d1<{ name: string }>('PRAGMA table_info(wants)').map(({ name }) => name);
    expect(columns).toEqual(WANT_COLUMNS);
    for (const name of columns) expect(name).not.toMatch(/mail|ip$|^ip|_ip|addr|ua$|agent|user|name|session|token/i);
  });

  test('送れる。持つのは、書いた文字と、日と、言語だけ。ログインしていても人とつながない', async () => {
    const member = await visitorOf('member');
    const mark = `soon-e2e-${Date.now()}`;
    const response = await member.post('/api/want', { want: `${mark} 机の上の時計`, why: '今のは大きい', now_doing: 'substitute', price_yen: 3000, x_handle: '@some_one', lang: 'ja' });
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ ok: true });
    const rows = d1<Record<string, unknown>>(`SELECT * FROM wants WHERE want LIKE '${mark}%'`);
    expect(rows).toHaveLength(1);
    expect(Object.keys(rows[0]).sort()).toEqual(['created_day', 'id', 'lang', 'now_doing', 'price_yen', 'want', 'why', 'x_handle']);
    expect(rows[0]).toMatchObject({ want: `${mark} 机の上の時計`, why: '今のは大きい', now_doing: 'substitute', price_yen: 3000, x_handle: 'some_one', lang: 'ja', created_day: new Date().toISOString().slice(0, 10) });
    // 行のどこにも、人の番号や handle は入らない
    expect(JSON.stringify(rows[0])).not.toContain(SOON_PEOPLE.member.handle);
    expect(rows[0].id).toMatch(/^[0-9a-f]{32}$/);
  });

  test('空、長すぎ、形の違うものは 400。ほかのサイトからは 403', async () => {
    const before = d1<{ n: number }>('SELECT COUNT(*) AS n FROM wants')[0].n;
    const long = 'あ'.repeat(WANT_LIMITS_TEXT.want + 1);
    for (const [body, field] of [
      [{ want: '' }, 'want'],
      [{ want: '   ' }, 'want'],
      [{}, 'want'],
      [{ want: long }, 'want'],
      [{ want: 'ok', why: 'い'.repeat(WANT_LIMITS_TEXT.why + 1) }, 'why'],
      [{ want: 'ok', now_doing: 'nothing' }, 'now_doing'],
      [{ want: 'ok', price_yen: -1 }, 'price_yen'],
      [{ want: 'ok', price_yen: WANT_LIMITS_TEXT.priceMax + 1 }, 'price_yen'],
      [{ want: 'ok', price_yen: '3000' }, 'price_yen'],
      [{ want: 'ok', x_handle: 'not a handle!' }, 'x_handle'],
    ] as const) {
      const response = await sendWant(body);
      expect(response.status, JSON.stringify(body).slice(0, 60)).toBe(400);
      expect(await response.json()).toEqual({ error: 'invalid', field });
    }
    expect((await fetch(new URL('/api/want', ownOrigin()), { method: 'POST', headers: { Origin: ownOrigin() }, body: 'not json' })).status).toBe(400);
    expect((await sendWant({ want: 'ok' }, { Origin: 'https://example.com' })).status).toBe(403);
    // ちょうど上限の長さは通る
    expect((await sendWant({ want: 'あ'.repeat(WANT_LIMITS_TEXT.want) })).status).toBe(201);
    expect(d1<{ n: number }>('SELECT COUNT(*) AS n FROM wants')[0].n).toBe(before + 1);
  });

  test('同じ所から続けて送ると 429（1分に5回まで）', async () => {
    const from = { 'CF-Connecting-IP': '203.0.113.77' };
    const statuses: number[] = [];
    for (let i = 0; i < 7; i += 1) statuses.push((await sendWant({ want: `rate ${i}` }, from)).status);
    expect(statuses.slice(0, 5)).toEqual([201, 201, 201, 201, 201]);
    expect(statuses.slice(5)).toEqual([429, 429]);
    // ほかの所からは送れる
    expect((await sendWant({ want: 'rate other' }, { 'CF-Connecting-IP': '203.0.113.78' })).status).toBe(201);
    // 数えるための行に、生の IP は残らない
    expect(JSON.stringify(d1('SELECT * FROM quotas'))).not.toContain('203.0.113');
  });

  test('画面から送れる。最初に見えるのは、欲しい物と値段と「送る」だけ', async ({ page }) => {
    const mark = `soon-ui-${Date.now()}`;
    await page.goto('/');
    const form = page.locator('[data-want]');
    await expect(form.getByLabel(copy.soon.want.want)).toBeVisible();
    await expect(form.getByLabel(copy.soon.want.why)).toBeHidden();
    // 空のまま送ると、送らずに知らせる
    await form.getByRole('button', { name: copy.soon.want.submit }).click();
    await expect(form.getByRole('alert')).toBeVisible();
    await form.getByLabel(copy.soon.want.want).fill(`${mark} 小さい照明`);
    await form.getByLabel(copy.soon.want.price).fill('5,000');
    await form.getByRole('button', { name: copy.soon.want.more }).click();
    await form.getByLabel(copy.soon.want.why).fill('机が暗い');
    await form.getByRole('button', { name: copy.soon.want.submit }).click();
    await expect(page.getByRole('status').filter({ hasText: copy.soon.want.thanks })).toBeVisible();
    const rows = d1<Record<string, unknown>>(`SELECT * FROM wants WHERE want LIKE '${mark}%'`);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ price_yen: 5000, why: '机が暗い', lang: 'ja' });
  });
});

// ---------------------------------------------------------------- 運営：一覧、CSV、新しいサイトの中

test.describe('運営', () => {
  test('欲しい物の一覧と CSV は運営だけ。<script> は文字のまま出る', async ({ page }) => {
    const script = `<script>window.__soonXss = 1</script><img src=x onerror="window.__soonXss = 2"> ${Date.now()}`;
    expect((await sendWant({ want: script, why: '=1+1', x_handle: 'csv_person' })).status).toBe(201);

    const operator = await visitorOf('operator');
    const list = await operator.fetch('/api/review/wants');
    expect(list.status).toBe(200);
    const { wants, total } = (await list.json()) as { wants: { want: string }[]; total: number };
    expect(total).toBeGreaterThan(0);
    expect(wants.some(({ want }) => want === script)).toBe(true);

    const csv = await operator.fetch('/api/review/wants.csv');
    expect(csv.status).toBe(200);
    expect(csv.headers.get('Content-Type')).toContain('text/csv');
    expect(csv.headers.get('Content-Disposition')).toMatch(/^attachment; filename="ludion-wants-\d{4}-\d{2}-\d{2}\.csv"$/);
    const text = Buffer.from(await csv.arrayBuffer()).toString('utf8');
    // 頭は BOM（表計算のソフトが UTF-8 と分かるように）
    expect(text.charCodeAt(0)).toBe(0xfeff);
    expect(text.split('\r\n')[0].slice(1).split(',').sort()).toEqual([...WANT_COLUMNS].sort());
    // 表計算のソフトが式として読まないように、頭に ' を付ける
    expect(text).toContain(`'=1+1`);
    expect(text).not.toMatch(/(^|,)=1\+1/m);

    await signIn(page, operator);
    await page.goto('/admin/wants');
    await expect(page.locator('[data-want-row]').filter({ hasText: script })).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __soonXss?: number }).__soonXss)).toBeUndefined();
    await expect(page.locator('[data-want-row] script, [data-want-row] img')).toHaveCount(0);
  });

  test('運営には新しいサイトが見える：LP、作る、商品、運営の画面', async ({ page }) => {
    const operator = await visitorOf('operator');
    const home = await html(operator, '/');
    expect(home.response.status).toBe(200);
    expect(home.body).toContain('<html data-site="inside" lang="ja">');
    expect(home.body).toContain('data-landing');
    expect(home.body).toContain(`<title>${copy.site.landing.pageTitle}</title>`);
    expect(home.response.headers.get('Cache-Control')).toBe('private, no-store');
    for (const path of ['/make', '/products', '/admin', '/admin/wants', '/admin/products', '/en', '/en/make', '/en/products']) {
      const { response, body } = await html(operator, path);
      expect(response.status, path).toBe(200);
      expect(body, path).toContain('data-site="inside"');
    }
    // 中でも、作品の道と API は閉じたまま
    expect((await operator.fetch('/p/seed-trail-guide')).status).toBe(302);
    expect((await operator.fetch('/api/works')).status).toBe(503);

    await signIn(page, operator);
    await page.goto('/');
    await expect(page.locator('[data-landing] h1')).toBeVisible();
    // 主な動作は1つ：「作りはじめる」で作る場所へ
    await page.locator('[data-landing]').getByRole('link', { name: copy.site.landing.start }).first().click();
    await expect(page).toHaveURL(/\/make$/);
    await expect(page.locator('[data-make] h1')).toBeVisible();
    await page.getByRole('navigation').getByRole('link', { name: copy.site.nav.products }).click();
    await expect(page).toHaveURL(/\/products$/);
    await expect(page.locator('[data-products]')).toBeVisible();
    await page.locator('[data-ops-link]').click();
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.locator('[data-site-mode]')).toHaveAttribute('data-site-mode', 'soon');
  });

  test('作る場所から送れる（運営）', async ({ page }) => {
    const mark = `soon-make-${Date.now()}`;
    await signIn(page, await visitorOf('operator'));
    await page.goto('/make');
    const form = page.locator('[data-want]');
    await form.getByLabel(copy.soon.want.want).fill(`${mark} 犬の首輪の灯り`);
    await form.getByRole('button', { name: copy.soon.want.submit }).click();
    await expect(page.getByRole('status').filter({ hasText: copy.soon.want.thanks })).toBeVisible();
    expect(d1(`SELECT id FROM wants WHERE want LIKE '${mark}%'`)).toHaveLength(1);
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
      expect(await home.text()).toContain('<html data-site="inside" lang="ja">');
      // 全員に同じものを出すので、soon のときの「置かない」は付けない
      expect(home.headers.get('Cache-Control')).not.toBe('private, no-store');
      for (const path of ['/make', '/products', '/en/make', '/en/products']) expect((await app.request(path, {}, env)).status, path).toBe(200);
      for (const path of ['/admin', '/admin/wants', '/admin/products', '/products/none']) expect((await app.request(path, {}, env)).status, path).toBe(404);
      expect((await app.request('/p/abc', {}, env)).status).toBe(302);
      expect((await app.request('/api/works', {}, env)).status).toBe(503);
      expect((await app.request('/api/review/products', {}, env)).status).toBe(404);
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
      for (const path of ['/make', '/products', '/products/abc', '/admin', '/admin/wants', '/admin/products']) expect((await app.request(path, {}, env)).status, path).toBe(404);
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
