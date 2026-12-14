// 欲しい物の欄（SOON001）。準備中のサーバー（playwright.config.ts の soon）で流す。
// ここで確かめること：送れる。空と長すぎるものは 400。回数の制限は 429。
// 表にメール、IP、UA、名前の列がない。出すときにエスケープする。一覧と CSV は運営だけ。
// 送った人とのつながり（user_id。DESIGN002）は、中に入れる人がログインして送ったときだけ。本人の口と退会は wants.live.spec.ts

import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { randomBytes, randomInt } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SOON_PEOPLE } from '../scripts/soon-fixture.mjs';
import { copyEn as en } from '../src/copy.en';
import { copy as ja } from '../src/copy';
import { WANT_LIMITS } from '../worker/quotaLimits';
import { WANT_COLUMNS, csvCell, parseWant } from '../worker/wantRules';
import { keepLocal, loginAs } from './soon-helpers';
import { Visitor, ownOrigin } from './visitor';

const WEB = join(import.meta.dirname, '..');
const WRANGLER = join(WEB, '../../node_modules/wrangler/bin/wrangler.js');
const PERSIST = process.env.LD_TEST_SOON_PERSIST_DIR!;
const FAKE_GITHUB = `http://localhost:${process.env.LD_TEST_GITHUB_PORT}`;
const OPEN_URL = process.env.LD_TEST_OPEN_URL!;

const quote = (text: string) => `'${text.replace(/'/g, "''")}'`;

/** 準備中のサーバーの D1 に SQL を投げる。 */
function d1<T = Record<string, unknown>>(sql: string): T[] {
  const out = execFileSync(process.execPath, [WRANGLER, 'd1', 'execute', 'ludion-app', '--local', '--persist-to', PERSIST, '--json', '--command', sql], {
    cwd: WEB,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  return (JSON.parse(out) as { results: T[] }[])[0].results;
}

/** ほかのテストと鍵が重ならない、使い捨ての IP。 */
const uniqueIp = () => `${randomInt(1, 224)}.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;
/** ほかのテストの行と見分ける印。 */
const mark = (label: string) => `${label}-${randomBytes(6).toString('hex')}`;

/** 欄を送る。IP は毎回変える（1分の窓と1日の数に当たらないように）。 */
function send(body: unknown, { ip = uniqueIp(), origin = ownOrigin() as string | null, cookie = '', agent = '' } = {}) {
  return fetch(new URL('/api/want', ownOrigin()), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'CF-Connecting-IP': ip,
      ...(origin === null ? {} : { Origin: origin }),
      ...(cookie ? { Cookie: cookie } : {}),
      ...(agent ? { 'User-Agent': agent } : {}),
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

const rowsWith = (text: string) => d1<Record<string, unknown>>(`SELECT * FROM wants WHERE want LIKE ${quote(`%${text}%`)}`);
test.beforeEach(async ({ page }) => {
  await keepLocal(page);
});

const total = () => d1<{ n: number }>('SELECT COUNT(*) AS n FROM wants')[0].n;

/** 運営としてログインした訪問者。 */
async function operator() {
  const visitor = new Visitor();
  expect((await loginAs(visitor, SOON_PEOPLE.operator.login)).status).toBe(302);
  expect((await visitor.me()).user.handle).toBe(SOON_PEOPLE.operator.handle);
  return visitor;
}

test.describe('送る', () => {
  test('全部の項目を送れる。置くのは、書いた文字と、送った日（UTC の日）と、言語だけ', async () => {
    const want = mark('机の上の小さな時計');
    const response = await send({ want: `  ${want}  `, why: '今の時計は大きい', now_doing: 'substitute', price_yen: 3000, x_handle: '@some_one', lang: 'ja' });
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ ok: true });
    expect(response.headers.get('set-cookie')).toBeNull();
    const rows = rowsWith(want);
    expect(rows).toHaveLength(1);
    const [row] = rows;
    expect(row).toMatchObject({ want, why: '今の時計は大きい', now_doing: 'substitute', price_yen: 3000, x_handle: 'some_one', lang: 'ja' });
    // 時刻は持たない。UTC の日だけ
    expect(row.created_day).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const today = new Date().toISOString().slice(0, 10);
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    expect([today, yesterday]).toContain(row.created_day);
    expect(String(row.id)).toMatch(/^[0-9a-f]{32}$/);
  });

  test('欲しい物だけでも送れる。任意の項目は空のまま。1000字ちょうどは通る', async () => {
    const want = mark('only');
    expect((await send({ want })).status).toBe(201);
    expect(rowsWith(want)[0]).toMatchObject({ why: null, now_doing: null, price_yen: null, x_handle: null, lang: 'ja' });
    const long = mark('long');
    expect((await send({ want: long + 'あ'.repeat(1000 - long.length), why: 'い'.repeat(1000), price_yen: 0, lang: 'en' })).status).toBe(201);
    expect(rowsWith(long)[0]).toMatchObject({ price_yen: 0, lang: 'en' });
    expect((await send({ want: mark('max'), price_yen: 1_000_000 })).status).toBe(201);
  });

  test('空と長すぎるものは 400。何も置かない', async () => {
    const before = total();
    const bad: [string, unknown, string][] = [
      ['欲しい物がない', {}, 'want'],
      ['欲しい物が空', { want: '' }, 'want'],
      ['欲しい物が空白だけ', { want: '   \n ' }, 'want'],
      ['欲しい物が文字でない', { want: 12 }, 'want'],
      ['欲しい物が1001字', { want: 'あ'.repeat(1001) }, 'want'],
      ['なぜが1001字', { want: 'x', why: 'い'.repeat(1001) }, 'why'],
      ['なぜが文字でない', { want: 'x', why: 5 }, 'why'],
      ['今の選び方にない値', { want: 'x', now_doing: 'whatever' }, 'now_doing'],
      ['値段が負', { want: 'x', price_yen: -1 }, 'price_yen'],
      ['値段が上限より上', { want: 'x', price_yen: 1_000_001 }, 'price_yen'],
      ['値段が整数でない', { want: 'x', price_yen: 1.5 }, 'price_yen'],
      ['値段が文字', { want: 'x', price_yen: '3000' }, 'price_yen'],
      ['X のハンドルが長い', { want: 'x', x_handle: 'a'.repeat(16) }, 'x_handle'],
      ['X のハンドルに使えない字', { want: 'x', x_handle: 'some one' }, 'x_handle'],
    ];
    for (const [name, body, field] of bad) {
      const response = await send(body);
      expect(response.status, name).toBe(400);
      expect(await response.json(), name).toEqual({ error: 'invalid', field });
    }
    for (const [name, body] of [
      ['JSON でない', 'want=x'],
      ['配列', '[]'],
      ['null', 'null'],
    ]) {
      const response = await send(body);
      expect(response.status, name).toBe(400);
    }
    expect((await send(JSON.stringify({ want: 'x', why: 'y'.repeat(20_000) }))).status).toBe(413);
    expect(total()).toBe(before);
  });

  test('確かめの決まり（worker/want.ts の parseWant）', () => {
    expect(parseWant({ want: ' a ' })).toEqual({ want: 'a', why: null, now_doing: null, price_yen: null, x_handle: null, lang: 'ja' });
    expect(parseWant({ want: 'a', why: ' ', now_doing: '', price_yen: null, x_handle: '@', lang: 'fr' })).toEqual({ want: 'a', why: null, now_doing: null, price_yen: null, x_handle: null, lang: 'ja' });
    expect(parseWant({ want: '😀'.repeat(1000) })).toMatchObject({ lang: 'ja' });
    expect(parseWant({ want: '😀'.repeat(1001) })).toEqual({ field: 'want' });
  });

  test('ほかのサイトからの POST と、Origin のない POST は 403。GET は 503', async () => {
    const before = total();
    expect((await send({ want: 'x' }, { origin: 'https://evil.example' })).status).toBe(403);
    expect((await send({ want: 'x' }, { origin: null })).status).toBe(403);
    expect((await send({ want: 'x' }, { origin: 'null' })).status).toBe(403);
    expect((await fetch(new URL('/api/want', ownOrigin()))).status).toBe(503);
    expect(total()).toBe(before);
  });
});

test.describe('回数の制限', () => {
  const config = readFileSync(join(WEB, 'wrangler.jsonc'), 'utf8');
  const limit = Number(/"name": "LIMIT_WANT"[^\n]*"limit": (\d+)/.exec(config)![1]);

  test('1分の窓（束縛 LIMIT_WANT）：同じ相手が上限を超えると 429。ほかの相手は通る', async () => {
    expect(limit).toBe(5);
    const ip = uniqueIp();
    // 中身が正しくない要求で数える（行を置かない）。窓の変わり目をまたいでも見つかるよう、上限の2倍と少しまで送る
    let limitedAt = -1;
    let limited: Response | null = null;
    for (let index = 0; index < limit * 2 + 2 && !limited; index += 1) {
      const response = await send({}, { ip });
      if (response.status === 429) {
        limitedAt = index;
        limited = response;
      } else expect(response.status).toBe(400);
    }
    expect(limitedAt).toBeGreaterThanOrEqual(limit);
    expect(await limited!.json()).toEqual({ error: 'rate_limited' });
    expect((await send({}, { ip: uniqueIp() })).status).toBe(400);
  });

  test('1日の数：同じ相手は上限まで。鍵は HMAC で、生の IP を置かない', async () => {
    const ip = uniqueIp();
    const want = mark('daily');
    expect((await send({ want }, { ip })).status).toBe(201);
    const keys = d1<{ key: string; bucket: string; n: number }>(`SELECT key, bucket, n FROM quotas WHERE key LIKE 'want:%' AND key <> 'want:*' ORDER BY rowid DESC LIMIT 1`);
    expect(keys).toHaveLength(1);
    const [{ key, bucket }] = keys;
    expect(key).toMatch(/^want:[0-9a-f]{32}$/);
    expect(JSON.stringify(d1('SELECT key FROM quotas'))).not.toContain(ip);
    // 上限まで数えたことにする
    d1(`UPDATE quotas SET n = ${WANT_LIMITS.perKeyDay} WHERE key = ${quote(key)} AND bucket = ${quote(bucket)}`);
    const blocked = await send({ want: mark('daily-over') }, { ip });
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toEqual({ error: 'rate_limited' });
    expect((await send({ want: mark('daily-other') })).status).toBe(201);
  });

  test('1日の数：全体の上限に達すると、だれからも受けない', async () => {
    expect((await send({ want: mark('all') })).status).toBe(201);
    const [{ bucket, n }] = d1<{ bucket: string; n: number }>(`SELECT bucket, n FROM quotas WHERE key = 'want:*' ORDER BY bucket DESC LIMIT 1`);
    try {
      d1(`UPDATE quotas SET n = ${WANT_LIMITS.allDay} WHERE key = 'want:*' AND bucket = ${quote(bucket)}`);
      const before = total();
      expect((await send({ want: mark('all-over') })).status).toBe(429);
      expect(total()).toBe(before);
    } finally {
      d1(`UPDATE quotas SET n = ${n} WHERE key = 'want:*' AND bucket = ${quote(bucket)}`);
    }
    expect((await send({ want: mark('all-after') })).status).toBe(201);
  });
});

test.describe('持たないもの', () => {
  /** 列の名前を語に分けたもの。 */
  const FORBIDDEN = ['email', 'mail', 'ip', 'addr', 'address', 'ua', 'agent', 'name', 'user', 'users', 'account', 'session', 'time', 'at'];

  test('表の列は、決めた13個だけ。メール、IP、UA、名前の列がない。人とのつながりは user_id の1つだけ', () => {
    const columns = d1<{ name: string }>('PRAGMA table_info(wants)').map((column) => column.name);
    // user_id と status は 12/14 の CEO の決定で足した（migrations/0015。DESIGN002）
    // reply、reply_day、status_day は DESIGN003 で足した（migrations/0016。運営の返事と、その日、進み具合を変えた日）
    expect(columns).toEqual(['id', 'want', 'why', 'now_doing', 'price_yen', 'x_handle', 'lang', 'created_day', 'user_id', 'status', 'reply', 'reply_day', 'status_day']);
    // 運営の一覧と CSV に出す列には、user_id がない
    // CSV に出す列には、user_id も、運営の返事と日もない
    expect([...WANT_COLUMNS].sort()).toEqual(columns.filter((column) => !['user_id', 'reply', 'reply_day', 'status_day'].includes(column)).sort());
    expect(WANT_COLUMNS).not.toContain('user_id');
    for (const column of columns.filter((name) => name !== 'user_id')) {
      for (const word of column.split('_')) expect(FORBIDDEN, column).not.toContain(word);
    }
    // ほかの表へのつながり（外部キー）はない（退会のときは、worker/account.ts が自分で消す）
    expect(d1('PRAGMA foreign_key_list(wants)')).toEqual([]);
    for (const file of ['migrations/0011_wants.sql', 'migrations/0015_want_owner.sql']) expect(readFileSync(join(WEB, file), 'utf8'), file).not.toMatch(/REFERENCES/i);
  });

  test('IP と UA を置かない。準備中に、運営でない人がログインして送っても、その人と結ばない', async () => {
    const visitor = new Visitor();
    await loginAs(visitor, SOON_PEOPLE.member.login);
    const cookie = [...visitor.cookies].map(([name, value]) => `${name}=${value}`).join('; ');
    const ip = '203.0.113.77';
    const agent = 'SoonSpecAgent/9.9';
    const want = mark('who');
    expect((await send({ want }, { ip, cookie, agent })).status).toBe(201);
    const stored = JSON.stringify(rowsWith(want));
    expect(stored).toContain(want);
    for (const secret of [ip, agent, SOON_PEOPLE.member.handle, SOON_PEOPLE.member.login, `soon-user-${SOON_PEOPLE.member.handle}`]) expect(stored).not.toContain(secret);
    expect(JSON.stringify(d1(`SELECT * FROM quotas WHERE key LIKE 'want:%'`))).not.toContain(ip);
    expect(rowsWith(want)[0]).toMatchObject({ user_id: null, status: 'received' });
    // 自分の頼んだ物の口にも出ない
    expect(((await (await visitor.fetch('/api/account/wants')).json()) as { wants: unknown[] }).wants).toEqual([]);
  });

  test('中に入れる人（準備中は運営）がログインして送った物にだけ、その人の id が付く。運営の一覧と CSV には出ない', async () => {
    const visitor = await operator();
    const cookie = [...visitor.cookies].map(([name, value]) => `${name}=${value}`).join('; ');
    const want = mark('own');
    const response = await send({ want }, { cookie });
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ ok: true, kept: true });
    const [row] = rowsWith(want);
    const [{ id }] = d1<{ id: string }>(`SELECT id FROM users WHERE handle = ${quote(SOON_PEOPLE.operator.handle)}`);
    expect(row).toMatchObject({ user_id: id, status: 'received' });
    const list = await (await visitor.fetch('/api/review/wants')).text();
    expect(list).toContain(want);
    expect(list).not.toContain('user_id');
    expect(list).not.toContain(id);
    const csv = await (await visitor.fetch('/api/review/wants.csv')).text();
    expect(csv).toContain(want);
    expect(csv).not.toContain(id);
    // 後のテストの数を変えないように、行を消す（自分の物を取り消す口で）
    expect((await visitor.fetch(`/api/account/wants/${row.id}`, { method: 'DELETE', headers: { Origin: ownOrigin() } })).status).toBe(204);
    expect(rowsWith(want)).toEqual([]);
  });
});

test.describe('運営の一覧と CSV', () => {
  const SCRIPT = '<script>window.__soonPwned = 1</script><img src=x onerror="window.__soonPwned = 2">';

  test('運営でない人には 404（一覧の API、CSV、画面）。POST は 503', async () => {
    const anonymous = new Visitor();
    const member = new Visitor();
    await loginAs(member, SOON_PEOPLE.member.login);
    for (const [name, visitor] of [
      ['ログインしていない人', anonymous],
      ['運営でない人', member],
    ] as const) {
      for (const path of ['/api/review/wants', '/api/review/wants.csv', '/admin/wants', '/en/admin/wants']) {
        const response = await visitor.fetch(path);
        expect(response.status, `${name} ${path}`).toBe(404);
        expect(await response.text(), `${name} ${path}`).not.toContain('created_day');
      }
      expect((await visitor.post('/api/review/wants')).status, name).toBe(503);
    }
  });

  test('運営は一覧を読める。新しい順で、全部の数が付く', async () => {
    const first = mark('list-first');
    const second = mark('list-second');
    expect((await send({ want: first, price_yen: 1200 })).status).toBe(201);
    expect((await send({ want: second, x_handle: 'list_person' })).status).toBe(201);
    const visitor = await operator();
    const response = await visitor.fetch('/api/review/wants');
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).not.toMatch(/public/);
    const body = (await response.json()) as { wants: Record<string, unknown>[]; total: number };
    expect(body.total).toBe(total());
    // 一覧には、CSV の列のほかに、運営の返事と、アカウントに結ばれているか（はい、いいえ）が付く（DESIGN003）。だれの物かは付かない
    expect(Object.keys(body.wants[0]).sort()).toEqual([...WANT_COLUMNS, 'reply', 'linked'].sort());
    const wants = body.wants.map((row) => row.want);
    expect(wants.indexOf(second)).toBeGreaterThanOrEqual(0);
    expect(wants.indexOf(second)).toBeLessThan(wants.indexOf(first));
    const page = await visitor.fetch('/admin/wants');
    expect(page.status).toBe(200);
  });

  test('CSV：運営だけが落とせる。値は " で囲み、式として読まれる頭には \' を足す', async () => {
    const formula = `=HYPERLINK("https://evil.example","${mark('csv')}")`;
    const quoted = mark('csv-quote');
    expect((await send({ want: formula, why: `${quoted} "quoted", and\nsecond line` })).status).toBe(201);
    expect((await send({ want: `${quoted} ${SCRIPT}` })).status).toBe(201);
    const visitor = await operator();
    const response = await visitor.fetch('/api/review/wants.csv');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/csv; charset=utf-8');
    expect(response.headers.get('content-disposition')).toMatch(/^attachment; filename="ludion-wants-\d{4}-\d{2}-\d{2}\.csv"$/);
    expect(response.headers.get('cache-control')).not.toMatch(/public/);
    const bytes = new Uint8Array(await response.arrayBuffer());
    // 頭は UTF-8 の BOM
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const csv = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes).slice(1);
    // 進み具合（status）を足した（DESIGN002）。user_id は出さない
    expect(csv.split('\r\n')[0]).toBe('id,created_day,lang,want,why,now_doing,price_yen,x_handle,status');
    expect(csv).toContain(`"'${formula.replaceAll('"', '""')}"`);
    expect(csv).toContain(`"${quoted} ""quoted"", and\nsecond line"`);
    expect(csv).toContain(`"${quoted} ${SCRIPT.replaceAll('"', '""')}"`);
    expect(csvCell('=1+1')).toBe(`"'=1+1"`);
    expect(csvCell('+1')).toBe(`"'+1"`);
    expect(csvCell('-1')).toBe(`"'-1"`);
    expect(csvCell('@x')).toBe(`"'@x"`);
    expect(csvCell('a"b')).toBe('"a""b"');
    expect(csvCell(null)).toBe('""');
    expect(csvCell(3000)).toBe('3000');
  });

  test('画面：<script> を送っても、文字として出る（動かない）。CSV を落とすリンクがある', async ({ page }) => {
    const want = mark('escape');
    expect((await send({ want: `${want} ${SCRIPT}`, why: SCRIPT, price_yen: 5000, now_doing: 'made', x_handle: 'escape_person' })).status).toBe(201);
    await page.context().addCookies([{ name: 'fake_user', value: SOON_PEOPLE.operator.login, url: FAKE_GITHUB }]);
    await page.goto('/auth/github?next=%2Fadmin%2Fwants');
    await expect(page).toHaveURL('/admin/wants');
    await expect(page.getByRole('heading', { level: 1, name: ja.wants.heading })).toBeVisible();
    const row = page.locator('[data-want-row]').filter({ hasText: want });
    await expect(row).toHaveCount(1);
    await expect(row).toContainText(`${want} ${SCRIPT}`);
    await expect(row).toContainText(ja.wants.yen(5000));
    await expect(row).toContainText(ja.soon.want.nowDoingOptions.made);
    await expect(row).toContainText('@escape_person');
    await expect(page.locator('[data-want-row] script, [data-want-row] img')).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { __soonPwned?: number }).__soonPwned)).toBeUndefined();
    await expect(page.locator('[data-wants-total]')).toHaveText(ja.wants.total(total()));
    await expect(page.getByRole('link', { name: ja.wants.csv })).toHaveAttribute('href', '/api/review/wants.csv');
    // Worker が返す HTML には、欲しい物の中身を入れない（人によって変えない）
    const html = await (await page.request.get('/admin/wants')).text();
    expect(html).not.toContain(want);
  });

  test('画面：運営でない人が開くと、見つからないページ', async ({ page }) => {
    await page.context().addCookies([{ name: 'fake_user', value: SOON_PEOPLE.member.login, url: FAKE_GITHUB }]);
    await page.goto('/auth/github?next=%2F');
    const response = await page.goto('/admin/wants');
    expect(response!.status()).toBe(404);
    await expect(page.locator('[data-want-row]')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: ja.wants.heading })).toHaveCount(0);
  });
});

test.describe('準備中のページの欄', () => {
  test('書いて送ると、お礼だけが出る。中身は POST /api/want にだけ送る（ほかの所へ送らない）', async ({ page }) => {
    const want = mark('form');
    const why = mark('form-why');
    const requests: { url: string; body: string }[] = [];
    page.on('request', (request) => requests.push({ url: request.url(), body: request.postData() ?? '' }));
    await page.goto('/');
    const text = ja.soon.want;
    await page.getByLabel(text.want).fill(want);
    // 最初に見えるのは、欲しい物と値段だけ。ほかの項目は「もう少し教える」で開く
    await expect(page.getByLabel(text.why)).toBeHidden();
    await page.getByRole('button', { name: text.more }).click();
    await page.getByLabel(text.why).fill(why);
    await page.getByRole('radio', { name: text.nowDoingOptions.enduring }).check();
    await page.getByLabel(text.price).fill('12,000');
    await page.getByLabel(text.x).fill('@form_person');
    await page.getByRole('button', { name: text.submit }).click();
    await expect(page.getByRole('status')).toHaveText(text.thanks);
    // 送った後は、欄を出さない
    await expect(page.getByRole('button', { name: text.submit })).toHaveCount(0);
    await expect(page.getByLabel(text.want)).toHaveCount(0);
    expect(rowsWith(want)[0]).toMatchObject({ want, why, now_doing: 'enduring', price_yen: 12000, x_handle: 'form_person', lang: 'ja' });
    // 欄の中身を持った要求は、自分のサイトの POST /api/want の1つだけ（Google アナリティクスにも送らない）
    const carrying = requests.filter(({ url, body }) => [want, why, 'form_person'].some((secret) => url.includes(secret) || body.includes(secret)));
    expect(carrying.map(({ url }) => new URL(url).pathname)).toEqual(['/api/want']);
    expect(new URL(carrying[0].url).origin).toBe(ownOrigin());
    expect(page.url()).not.toContain(want);
  });

  test('英語のページから送ると、言語は en。お礼は英語', async ({ page }) => {
    const want = mark('form-en');
    await page.goto('/en');
    await page.getByLabel(en.soon.want.want).fill(want);
    await page.getByRole('button', { name: en.soon.want.submit }).click();
    await expect(page.getByRole('status')).toHaveText(en.soon.want.thanks);
    expect(rowsWith(want)[0]).toMatchObject({ lang: 'en', price_yen: null, now_doing: null });
  });

  test('空のまま、または値段が数字でないときは、送らずにその場で知らせる', async ({ page }) => {
    const before = total();
    let posted = 0;
    page.on('request', (request) => {
      if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/want') posted += 1;
    });
    await page.goto('/');
    const text = ja.soon.want;
    await page.getByRole('button', { name: text.submit }).click();
    await expect(page.getByRole('alert')).toHaveText(text.errors.want);
    await page.getByLabel(text.want).fill(mark('form-bad'));
    await page.getByLabel(text.price).fill('たくさん');
    await page.getByRole('button', { name: text.submit }).click();
    await expect(page.getByRole('alert')).toHaveText(text.errors.price);
    await page.getByLabel(text.price).fill('');
    await page.getByRole('button', { name: text.more }).click();
    await page.getByLabel(text.x).fill('not a handle');
    await page.getByRole('button', { name: text.submit }).click();
    await expect(page.getByRole('alert')).toHaveText(text.errors.x);
    expect(posted).toBe(0);
    expect(total()).toBe(before);
  });
});

test.describe('今までの形（SITE_MODE が open）のサーバーでは', () => {
  test('欲しい物の欄の道はない（404）。/ は今までのホーム', async () => {
    const origin = new URL(OPEN_URL).origin;
    const response = await fetch(new URL('/api/want', OPEN_URL), { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: JSON.stringify({ want: 'x' }) });
    expect(response.status).toBe(404);
    expect((await fetch(new URL('/api/review/wants', OPEN_URL))).status).toBe(404);
    expect((await fetch(new URL('/admin/wants', OPEN_URL))).status).toBe(404);
    const html = await (await fetch(OPEN_URL)).text();
    expect(html).not.toContain('data-site=');
    expect(html).toContain('data-masonry');
    expect(html).not.toContain(ja.soon.lead);
  });
});
