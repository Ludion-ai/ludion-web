// 全員に出す形（SITE_MODE が "live"）の道と、頼んだ物の持ち主（DESIGN002）。live のサーバーで流す（scripts/test-server.mjs）。
// - ログインしていない人の / は入口（LP）。ログインした人の / はハブ（/home）へ移る。ハブは、ログインしていない人には出さない
// - 人で変わる答えは、共有のキャッシュに置かない
// - 新しい登録は、live では開く（準備中のサーバーで止まることは soon.spec.ts）
// - ログインして送った物にだけ、その人の id が付く。読めるのは本人だけ。取り消せる。退会で消える

import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { randomBytes, randomInt } from 'node:crypto';
import { join } from 'node:path';
import { SOON_PEOPLE } from '../scripts/soon-fixture.mjs';
import { copy } from '../src/copy';
import { copyEn } from '../src/copy.en';
import { WANT_STATUSES } from '../worker/wantRules';
import { checkScreen } from './design-landing';
import { keepLocal, loginAs, signInAs } from './soon-helpers';
import { Visitor, ownOrigin } from './visitor';

const WEB = join(import.meta.dirname, '..');
const WRANGLER = join(WEB, '../../node_modules/wrangler/bin/wrangler.js');
const PERSIST = process.env.LD_TEST_LIVE_PERSIST_DIR!;
const FAKE_GOOGLE = `http://localhost:${process.env.LD_TEST_GOOGLE_PORT}`;

const quote = (text: string) => `'${text.replace(/'/g, "''")}'`;

/** live のサーバーの D1 を直に読む。 */
function d1<T = Record<string, unknown>>(sql: string): T[] {
  const out = execFileSync(process.execPath, [WRANGLER, 'd1', 'execute', 'ludion-app', '--local', '--persist-to', PERSIST, '--json', '--command', sql], {
    cwd: WEB,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  return (JSON.parse(out) as { results: T[] }[])[0].results;
}

const mark = (label: string) => `${label}-${randomBytes(6).toString('hex')}`;
const uniqueIp = () => `${randomInt(1, 224)}.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;
const userId = (person: keyof typeof SOON_PEOPLE) => `soon-user-${SOON_PEOPLE[person].handle}`;

async function visitorOf(person: keyof typeof SOON_PEOPLE) {
  const visitor = new Visitor();
  expect((await loginAs(visitor, SOON_PEOPLE[person].login)).status).toBe(302);
  return visitor;
}

/** 欲しい物を送る。IP は毎回変える（回数の制限に当たらないように）。 */
const send = (visitor: Visitor, body: unknown) => visitor.fetch('/api/want', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: ownOrigin(), 'CF-Connecting-IP': uniqueIp() }, body: JSON.stringify(body) });
const ownWants = async (visitor: Visitor) => ((await (await visitor.fetch('/api/account/wants')).json()) as { wants: { id: string; want: string; created_day: string; status: string }[] }).wants;
const cancel = (visitor: Visitor, id: string, origin: string | null = ownOrigin()) => visitor.fetch(`/api/account/wants/${id}`, { method: 'DELETE', headers: origin ? { Origin: origin } : {} });
/** その人の頼んだ物を、全部取り消す（テストの前と後の片付け）。 */
async function clear(visitor: Visitor) {
  for (const { id } of await ownWants(visitor)) expect((await cancel(visitor, id)).status).toBe(204);
}

test.beforeEach(async ({ page }) => {
  await keepLocal(page);
});

// ---------------------------------------------------------------- 道とキャッシュ
test.describe('道とキャッシュ', () => {
  test('ログインしていない人：/ は入口（LP）。ハブは出さず、ログインの画面へ送る。共有のキャッシュに置かない', async () => {
    const guest = new Visitor();
    for (const [path, lang] of [
      ['/', 'ja'],
      ['/en', 'en'],
      ['/welcome', 'ja'],
    ] as const) {
      const response = await guest.fetch(path);
      const body = await response.text();
      expect(response.status, path).toBe(200);
      // 入口（/）には、ログインしていない人の印が付く（帯を出さないため。DESIGN003）。/welcome には付かない
      expect(body, path).toContain(`<html data-site="inside"${path === '/welcome' ? '' : ' data-anon'} lang="${lang}">`);
      expect(body, path).toContain('data-landing');
      expect(body, path).not.toContain('data-hub');
      expect(response.headers.get('Cache-Control'), path).toBe('private, no-store');
    }
    for (const [path, to] of [
      ['/home', '/login?next=%2Fhome'],
      ['/en/home', '/en/login?next=%2Fen%2Fhome'],
    ] as const) {
      const response = await guest.fetch(path);
      expect(response.status, path).toBe(302);
      expect(response.headers.get('location'), path).toBe(to);
      expect(response.headers.get('Cache-Control'), path).toBe('private, no-store');
      expect(await response.text(), path).not.toContain('data-hub');
    }
    // 自分の頼んだ物の口は、ログインしていない人には 401
    expect((await guest.fetch('/api/account/wants')).status).toBe(401);
    expect((await cancel(guest, 'a'.repeat(32))).status).toBe(401);
  });

  test('ログインした人：/ はハブへ移る。ハブの HTML は、人で変わらない（その人の物は、載った後に API で読む）', async () => {
    const member = await visitorOf('member');
    const operator = await visitorOf('operator');
    for (const [path, to] of [
      ['/', '/home'],
      ['/en', '/en/home'],
    ] as const) {
      const response = await member.fetch(path);
      expect(response.status, path).toBe(302);
      expect(response.headers.get('location'), path).toBe(to);
      expect(response.headers.get('Cache-Control'), path).toBe('private, no-store');
    }
    const hub = await member.fetch('/home');
    const body = await hub.text();
    expect(hub.status).toBe(200);
    expect(hub.headers.get('Cache-Control')).toBe('private, no-store');
    expect(body).toContain('data-hub');
    expect(body).toContain(`<title>${copy.site.hub.pageTitle}</title>`);
    expect(body).not.toContain(SOON_PEOPLE.member.handle);
    expect(await (await operator.fetch('/home')).text()).toBe(body);
    expect(await (await member.fetch('/en/home')).text()).toContain(`<title>${copyEn.site.hub.pageTitle}</title>`);
    // 入口は、ログインした人も /welcome で読める
    expect(await (await member.fetch('/welcome')).text()).toContain('data-landing');
  });

  test('画面：入口の欄に書いて送ると、その文を持って「作る」へ。ログインすると / はハブで、頼んだ物が出る。取り消せる', async ({ page }) => {
    const member = await visitorOf('member');
    await clear(member);
    const said = mark('窓ぎわの小さな明かり');

    // ログインしていない人：入口。上の帯に「ログイン」
    await page.goto('/');
    await expect(page.locator('[data-landing] h1')).toBeVisible();
    await expect(page.locator('[data-account-slot]').getByRole('link', { name: copy.site.nav.login })).toHaveAttribute('href', '/login?next=%2Fhome');
    const composer = page.locator('[data-hero] [data-composer]');
    await composer.getByRole('textbox').fill(said);
    await composer.getByRole('textbox').press('Enter');
    await expect(page).toHaveURL(/\/make$/);
    await expect(page.locator('[data-make] textarea[name="want"]')).toHaveValue(said);
    // ログインしていないので、「ホームに出ます」は出さない
    await expect(page.locator('[data-kept]')).toHaveCount(0);
    // 確かめる段の文：ログインしていない人には「集めません」
    const make = page.locator('[data-make]');
    const toConfirm = async () => {
      for (const step of ['now', 'price', 'confirm']) {
        await make.getByRole('button', { name: copy.site.make.next }).click();
        await expect(make).toHaveAttribute('data-step', step);
      }
    };
    await toConfirm();
    await expect(make.locator('[data-make-note]')).toContainText(copy.soon.want.privacy);
    await expect(make.locator('[data-make-note]')).not.toContainText(copy.soon.want.privacyLinked);
    // 持ってきた文は一度だけ。読み直すと、もうない
    await page.reload();
    await expect(page.locator('[data-make] textarea[name="want"]')).toHaveValue('');

    // ログインした人：/ はハブ。まだ何も頼んでいない
    await signInAs(page, SOON_PEOPLE.member.login);
    await page.goto('/');
    await expect(page).toHaveURL(/\/home$/);
    const hub = page.locator('[data-hub]');
    // あいさつは出さない（DESIGN006）。だれかは、左の列のいちばん下に出る（下で見る）
    await expect(hub.locator('[data-hello]')).toHaveCount(0);
    await expect(hub.locator('[data-wants-empty]')).toHaveText(copy.site.hub.wants.empty);
    // この幅（1280）でログインした人は、上の帯の代わりに左の列。本人への道は、列のいちばん下（DESIGN005）
    await expect(page.locator('[data-rail-foot] a[href="/account"]')).toBeVisible();
    await expect(page.locator('[data-rail-foot] a[href="/account"]')).toContainText(SOON_PEOPLE.member.handle);
    // 「作る」では、アカウントに結ぶことを、送る段で1回だけ言う（DESIGN006 で、最初の段の「ホームに出ます」を外した）
    await page.goto('/make');
    await expect(page.locator('[data-kept]')).toHaveCount(0);
    await expect(page.locator('[data-make-note]')).toHaveCount(0);
    // 確かめる段の文：アカウントに結ぶと言う。「名前…は集めません」とだけは言わない
    await make.getByLabel(copy.soon.want.want).fill(said);
    await toConfirm();
    await expect(make.locator('[data-make-note]')).toContainText(copy.soon.want.privacyLinked);
    await expect(make.locator('[data-make-note]')).not.toContainText(copy.soon.want.privacy);
    expect(copy.soon.want.privacyLinked).not.toContain('名前');

    // 送ると、ハブに出る。進み具合は「受け取りました」
    expect((await send(member, { want: said, lang: 'ja' })).status).toBe(201);
    await page.goto('/home');
    const item = hub.locator('[data-want-item]');
    await expect(item).toHaveCount(1);
    await expect(item).toContainText(said);
    await expect(item.locator('[data-want-status]')).toHaveAttribute('data-want-status', 'received');
    await expect(item.locator('[data-want-status]')).toContainText(copy.site.hub.wants.status.received);
    // ほかの人の物、数、届く日は出さない
    await expect(hub.locator('[data-wants]')).not.toContainText(/\d+\s*(?:人|件)/);

    // 知らせ：伝えただけでは、知らせは出ない。伝えた物は、左の列にある（DESIGN005）
    await expect(hub.locator('[data-hub-feed]')).toHaveCount(0);

    // 取り消す：行から1件のページへ行き、一度たずねてから消す（取り消しは、1件のページでする。DESIGN004）
    // この幅（1280）は PC の形なので、頼んだ物の行は左の列にある（DESIGN005）
    await expect(page.locator('[data-rail-wants] a')).toHaveText([said]);
    await page.locator('[data-rail-wants] a').click();
    await expect(page).toHaveURL(/\/requests\/[0-9a-f]{32}$/);
    const detail = page.locator('[data-request-detail]');
    await detail.locator('[data-request-cancel]').click();
    await expect(detail.getByRole('status')).toHaveText(copy.site.hub.wants.cancelAsk);
    await detail.getByRole('button', { name: copy.site.hub.wants.cancelNo }).click();
    await expect(detail.locator('[data-request-cancel]')).toBeVisible();
    await detail.locator('[data-request-cancel]').click();
    await detail.getByRole('button', { name: copy.site.hub.wants.cancelYes }).click();
    await expect(page).toHaveURL(/\/requests$/);
    await expect(page.locator('[data-wants-empty]')).toBeVisible();
    await page.goto('/home');
    await expect(hub.locator('[data-wants-empty]')).toBeVisible();
    // 知らせがない人には、空の履歴を描かない（DESIGN005）
    await expect(hub.locator('[data-hub-feed]')).toHaveCount(0);
    expect(d1(`SELECT id FROM wants WHERE want = ${quote(said)}`)).toEqual([]);
  });
});

// ---------------------------------------------------------------- 新しい登録
test.describe('新しい登録（live では開く）', () => {
  test('GitHub：はじめての人がログインすると、人ができて、/ はハブになる', async () => {
    const login = `live-new-${randomBytes(4).toString('hex')}`;
    const before = d1<{ n: number }>('SELECT COUNT(*) AS n FROM users')[0].n;
    const newcomer = new Visitor();
    const back = await loginAs(newcomer, login);
    expect(back.status).toBe(302);
    expect(back.headers.get('location')).not.toContain('signup_closed');
    expect(newcomer.cookies.has('ld_session')).toBe(true);
    const me = (await newcomer.me()) as { user: { handle: string } | null; operator?: boolean };
    expect(me.user).not.toBeNull();
    expect(d1<{ n: number }>('SELECT COUNT(*) AS n FROM users')[0].n).toBe(before + 1);
    expect((await newcomer.fetch('/')).headers.get('location')).toBe('/home');
    // 新しい人は運営ではない。運営の画面は 404 のまま
    expect((await newcomer.fetch('/admin')).status).toBe(404);
    expect((await newcomer.fetch('/api/review/wants')).status).toBe(404);
  });

  test('Google：名前を決める画面（/signup）が開き、登録できる', async () => {
    const login = `livegoogle${randomBytes(4).toString('hex')}`;
    const google = new Visitor();
    const back = await google.googleLogin(login);
    expect(back.status).toBe(302);
    expect(back.headers.get('location')).toBe('/signup');
    const page = await google.fetch('/signup');
    expect(page.status).toBe(200);
    expect(await page.text()).toContain('<html data-site="inside" lang="ja">');
    expect((await google.fetch('/auth/signup/pending')).status).toBe(200);
    expect((await google.fetch(`/api/signup/handle-check?handle=${login}g`)).status).toBe(200);
    expect((await google.post('/auth/signup/complete', { handle: `${login}g` })).status).toBe(200);
    expect(((await google.me()) as { user: { handle: string } }).user.handle).toBe(`${login}g`);
  });

  test('画面：はじめての人が、上の帯の「ログイン」から Google で入り、名前を決めると、ハブに着く', async ({ page }) => {
    const login = `livepage${randomBytes(4).toString('hex')}`;
    await page.context().addCookies([{ name: 'fake_google', value: login, url: FAKE_GOOGLE }]);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await page.locator('[data-account-slot]').getByRole('link', { name: copy.site.nav.login }).click();
    await expect(page).toHaveURL(/\/login\?next=%2Fhome$/);
    await page.getByRole('link', { name: copy.login.google }).click();
    // 名前を決める画面。新しいサイトの骨組みで出る
    await expect(page).toHaveURL(/\/signup/);
    await expect(page.getByRole('heading', { level: 1, name: copy.signup.heading })).toBeVisible();
    await expect(page.locator('[data-soon] > header [data-bar]')).toBeVisible();
    const field = page.getByLabel(copy.signup.label);
    await expect(field).not.toHaveValue('');
    await field.fill(`${login}p`);
    await expect(page.getByText(copy.account.handle.ok)).toBeVisible();
    await checkScreen(page, '登録の画面');
    await page.getByRole('button', { name: copy.signup.submit }).click();
    await expect(page).toHaveURL(/\/home$/);
    // あいさつは出さない（DESIGN006）。決めた名前は、左の列のいちばん下に出る
    await expect(page.locator('[data-rail-foot] a[href="/account"]')).toContainText(`Name of ${login}`);
    await expect(page.locator('[data-wants-empty]')).toBeVisible();
    expect(d1(`SELECT handle FROM users WHERE handle = ${quote(`${login}p`)}`)).toHaveLength(1);
  });

  test('ログインの画面は、登録が止まっているとは言わない。今までの作品の道は閉じたまま', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('link', { name: copy.login.github })).toBeVisible();
    await expect(page.getByText(copy.login.signupClosed)).toHaveCount(0);
    await expect(page.getByText(copy.login.soonNote)).toHaveCount(0);
    await expect(page.locator('[data-signup-closed]')).toHaveCount(0);
    const guest = new Visitor();
    expect((await guest.fetch('/new')).status).toBe(302);
    expect((await guest.fetch('/api/works')).status).toBe(503);
  });
});

// ---------------------------------------------------------------- 頼んだ物の持ち主
test.describe('頼んだ物の持ち主', () => {
  test('ログインして送った物にだけ、その人の id が付く。ログインしていない人の物には付かない', async () => {
    const member = await visitorOf('member');
    await clear(member);
    const own = mark('own');
    const anonymous = mark('anonymous');
    const linked = await send(member, { want: own });
    expect(linked.status).toBe(201);
    expect(await linked.json()).toEqual({ ok: true, kept: true });
    const loose = await send(new Visitor(), { want: anonymous });
    expect(loose.status).toBe(201);
    expect(await loose.json()).toEqual({ ok: true });
    expect(d1(`SELECT user_id, status FROM wants WHERE want = ${quote(own)}`)).toEqual([{ user_id: userId('member'), status: 'received' }]);
    expect(d1(`SELECT user_id, status FROM wants WHERE want = ${quote(anonymous)}`)).toEqual([{ user_id: null, status: 'received' }]);
    // 置くのは id だけ。名前、IP、UA の列はない
    expect(d1<{ name: string }>('PRAGMA table_info(wants)').map((column) => column.name)).toEqual(['id', 'want', 'why', 'now_doing', 'price_yen', 'x_handle', 'lang', 'created_day', 'user_id', 'status', 'reply', 'reply_day', 'status_day']);
    await clear(member);
  });

  test('読めるのは本人だけ。返すのは、id、欲しい物、送った日、進み具合と、進み具合が変わった日、返事が届いた日だけ（返事の文は返さない）。人で変わるので、キャッシュに置かない', async () => {
    const member = await visitorOf('member');
    const other = await visitorOf('pageLeaver');
    await clear(member);
    await clear(other);
    const mine = mark('mine');
    const theirs = mark('theirs');
    expect((await send(member, { want: mine, why: '理由', price_yen: 1200, x_handle: 'someone' })).status).toBe(201);
    expect((await send(other, { want: theirs })).status).toBe(201);

    const response = await member.fetch('/api/account/wants');
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    const { wants } = (await response.json()) as { wants: Record<string, unknown>[] };
    expect(wants).toHaveLength(1);
    // 日は、ハブの「知らせ」のため（DESIGN004）。なぜ、値段、X のハンドル、返事の文は、1件の口でだけ返す
    expect(Object.keys(wants[0]).sort()).toEqual(['created_day', 'id', 'reply_day', 'status', 'status_day', 'want']);
    expect(wants[0]).toMatchObject({ want: mine, status: 'received', status_day: null, reply_day: null });
    expect(JSON.stringify(wants)).not.toContain(theirs);
    expect((await ownWants(other)).map((row) => row.want)).toEqual([theirs]);

    // ほかの人の物は取り消せない（ないのと同じ 404）。行は残る
    const theirId = (await ownWants(other))[0].id;
    expect((await cancel(member, theirId)).status).toBe(404);
    expect((await cancel(member, 'not-an-id')).status).toBe(404);
    expect(d1(`SELECT id FROM wants WHERE id = ${quote(theirId)}`)).toHaveLength(1);
    // ほかのサイトからの DELETE は 403
    expect((await cancel(other, theirId, 'https://evil.example')).status).toBe(403);
    expect((await cancel(other, theirId, null)).status).toBe(403);
    // 本人は取り消せる。行が消える
    expect((await cancel(other, theirId)).status).toBe(204);
    expect(d1(`SELECT id FROM wants WHERE id = ${quote(theirId)}`)).toEqual([]);
    expect((await cancel(other, theirId)).status).toBe(404);
    await clear(member);
  });

  test('進み具合は、運営だけが変えられる。本人のハブの口に、そのまま出る。運営の一覧と CSV に、だれの物かは出ない', async () => {
    const member = await visitorOf('member');
    const operator = await visitorOf('operator');
    await clear(member);
    const want = mark('status');
    expect((await send(member, { want })).status).toBe(201);
    const [{ id }] = await ownWants(member);
    const setStatus = (visitor: Visitor, target: string, status: unknown) => visitor.post(`/api/review/wants/${target}/status`, { status });

    // 運営でない人（本人も）は変えられない：ないのと同じ 404
    expect((await setStatus(member, id, 'shipped')).status).toBe(404);
    expect((await setStatus(new Visitor(), id, 'shipped')).status).toBe(404);
    expect((await ownWants(member))[0].status).toBe('received');
    // 運営：決めた値だけ
    expect((await setStatus(operator, id, 'done')).status).toBe(400);
    expect((await setStatus(operator, id, '')).status).toBe(400);
    expect((await setStatus(operator, 'f'.repeat(32), 'read')).status).toBe(404);
    expect(WANT_STATUSES).toEqual(['received', 'read', 'designing', 'making', 'shipped']);
    for (const status of WANT_STATUSES) {
      const response = await setStatus(operator, id, status);
      expect(response.status, status).toBe(200);
      expect(await response.json()).toEqual({ ok: true, status });
      expect((await ownWants(member))[0].status).toBe(status);
    }
    // ほかのサイトからの POST は 403
    expect((await operator.post(`/api/review/wants/${id}/status`, { status: 'read' }, 'https://evil.example')).status).toBe(403);

    const list = await (await operator.fetch('/api/review/wants')).text();
    expect(list).toContain(want);
    expect(list).not.toContain('user_id');
    expect(list).not.toContain(userId('member'));
    const csv = await (await operator.fetch('/api/review/wants.csv')).text();
    expect(csv).toContain(want);
    expect(csv).not.toContain(userId('member'));
    await clear(member);
  });

  test('退会すると、その人の頼んだ物は消える。ほかの人の物と、ログインしていない人の物は残る', async () => {
    const leaver = await visitorOf('leaver');
    const member = await visitorOf('member');
    await clear(member);
    const gone = mark('gone');
    const stays = mark('stays');
    const loose = mark('loose');
    expect((await send(leaver, { want: gone })).status).toBe(201);
    expect((await send(leaver, { want: `${gone} 2` })).status).toBe(201);
    expect((await send(member, { want: stays })).status).toBe(201);
    expect((await send(new Visitor(), { want: loose })).status).toBe(201);
    const theirs = d1<{ id: string }>(`SELECT id FROM wants WHERE user_id = ${quote(userId('leaver'))}`);
    expect(theirs).toHaveLength(2);
    // 運営の返事も、その行と一緒に消える（DESIGN003）
    const operator = await visitorOf('operator');
    const reply = mark('reply');
    expect((await operator.post(`/api/review/wants/${theirs[0].id}/reply`, { reply })).status).toBe(200);
    expect(d1(`SELECT id FROM wants WHERE reply = ${quote(reply)}`)).toHaveLength(1);

    expect((await leaver.post('/api/account/delete')).status).toBe(204);
    expect(d1(`SELECT id FROM wants WHERE reply = ${quote(reply)}`)).toEqual([]);
    expect(d1(`SELECT id FROM users WHERE id = ${quote(userId('leaver'))}`)).toEqual([]);
    expect(d1(`SELECT id FROM wants WHERE user_id = ${quote(userId('leaver'))}`)).toEqual([]);
    expect(d1(`SELECT id FROM wants WHERE want LIKE ${quote(`${gone}%`)}`)).toEqual([]);
    expect(d1(`SELECT user_id FROM wants WHERE want = ${quote(stays)}`)).toEqual([{ user_id: userId('member') }]);
    expect(d1(`SELECT user_id FROM wants WHERE want = ${quote(loose)}`)).toEqual([{ user_id: null }]);
    await clear(member);
  });

  test('運営の画面：進み具合を選ぶと、置かれる', async ({ page }) => {
    const member = await visitorOf('member');
    await clear(member);
    const want = mark('pick');
    expect((await send(member, { want })).status).toBe(201);
    await signInAs(page, SOON_PEOPLE.operator.login);
    await page.goto('/admin/wants');
    const row = page.locator('[data-want-row]', { hasText: want });
    await expect(row.locator('select[data-want-status]')).toHaveValue('received');
    await row.locator('select[data-want-status]').selectOption('designing');
    await expect.poll(async () => (await ownWants(member))[0].status).toBe('designing');
    await expect(row.locator('select[data-want-status]')).toHaveValue('designing');
    // 画面に、だれの物かは出ない
    await expect(row).not.toContainText(SOON_PEOPLE.member.handle);
    await clear(member);
  });
});
