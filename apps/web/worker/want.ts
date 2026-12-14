// 欲しい物の欄（SOON001）。準備中のページから、欲しい物と、払ってよい値段を受け取る。
//
// - POST /api/want：だれでも送れる（ログインは要らない）。準備中のときだけ受ける。
// - 持つのは、本人が欄に書いた文字と、送った日（UTC の日）、ページの言語、進み具合。
//   メール、IP、UA、名前は持たない。
// - ログインして送ったときだけ、本人の users.id を付ける（DESIGN002。12/14 に CEO が決定。CLAUDE.md 原則6）。
//   本人のハブ（/home）に出すためで、運営の一覧と CSV には出さない。ログインしていない人の物には何も付けない。
//   本人の一覧と取り消しは worker/account.ts（/api/account/wants）。退会で消える。
// - 文は文字のまま置く。出すときは、出す側が必ずエスケープする（運営の画面は React、CSV は csvCell）。
// - 1分の窓は束縛 LIMIT_WANT（app.ts）、1日の数は quota.ts の takeWantQuota。
// - 運営の一覧と CSV は review.ts（運営だけ。ほかの人には 404）。

import { Hono } from 'hono';
import type { Env } from './env';
import { isSameOrigin } from './origin';
import { takeWantQuota } from './quota';
import { getSessionUser, randomHex } from './session';
import { isSoon } from './siteMode';
import { canEnter } from './siteView';
import { OWN_WANTS_MAX, WANT_COLUMNS, parseWant, type OwnWant, type OwnWantDetail, type WantRow, type WantStatus } from './wantRules';

const MAX_JSON_BYTES = 16 * 1024;
const ID_BYTES = 16;

export const want = new Hono<{ Bindings: Env }>();

want.post('/', async (c) => {
  // 開いた形（SITE_MODE が open）では欄を出さないので、道もない
  if (!isSoon(c.env)) return c.json({ error: 'not_found' }, 404);
  if (!isSameOrigin(c)) return c.json({ error: 'forbidden_origin' }, 403);
  if (Number(c.req.header('Content-Length') ?? '0') > MAX_JSON_BYTES) return c.json({ error: 'too_large' }, 413);
  const raw = await c.req.text().catch(() => '');
  if (raw.length > MAX_JSON_BYTES) return c.json({ error: 'too_large' }, 413);
  let body: unknown = null;
  try {
    body = JSON.parse(raw);
  } catch {
    // 下で 400
  }
  if (body === null || typeof body !== 'object' || Array.isArray(body)) return c.json({ error: 'bad_request' }, 400);
  const parsed = parseWant(body as Record<string, unknown>);
  if ('field' in parsed) return c.json({ error: 'invalid', field: parsed.field }, 400);

  // 1日の数。IP はその場で HMAC にして数えるだけで、欲しい物の行には付けない
  if (!(await takeWantQuota(c.env, c.req.header('CF-Connecting-IP')))) return c.json({ error: 'rate_limited' }, 429);

  // 新しいサイトの中に入れる人（"live" は全員、"soon" は運営）がログインして送った物にだけ、本人の id を付ける。
  // ログインしていない人と、"soon" の運営でない人は、前と同じで何も付けない（ハブが見えない人の物を、黙って結ばない）
  const owner = (await canEnter(c)) ? ((await getSessionUser(c))?.id ?? null) : null;
  await c.env.DB.prepare('INSERT INTO wants (id, want, why, now_doing, price_yen, x_handle, lang, created_day, user_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(randomHex(ID_BYTES), parsed.want, parsed.why, parsed.now_doing, parsed.price_yen, parsed.x_handle, parsed.lang, new Date().toISOString().slice(0, 10), owner)
    .run();
  // ほかの人の答えも、置いた行の番号も返さない。結んだかどうかだけ返す（画面が「ホームに出ます」と言うため）
  // 結んだときだけ、そのことを返す（結ばないときの答えは、今までと同じ形）
  return c.json(owner === null ? { ok: true } : { ok: true, kept: true }, 201);
});

/** 本人が送った物。新しい順。ほかの人の物は、どの道でも返さない。 */
export async function listOwnWants(db: D1Database, userId: string): Promise<OwnWant[]> {
  const { results } = await db
    .prepare('SELECT id, want, created_day, status, status_day, reply_day FROM wants WHERE user_id = ? ORDER BY created_day DESC, rowid DESC LIMIT ?')
    .bind(userId, OWN_WANTS_MAX)
    .all<OwnWant>();
  return results;
}

/** 本人が、自分の物を1つ取り消す（行ごと消す）。自分の物でなければ false。 */
export async function deleteOwnWant(db: D1Database, userId: string, id: string): Promise<boolean> {
  const result = await db.prepare('DELETE FROM wants WHERE id = ? AND user_id = ?').bind(id, userId).run();
  return result.meta.changes > 0;
}

/** 本人が送った物の1件（DESIGN003）。自分の物でなければ null。 */
export async function getOwnWant(db: D1Database, userId: string, id: string): Promise<OwnWantDetail | null> {
  return await db
    .prepare('SELECT id, want, why, now_doing, price_yen, x_handle, created_day, status, status_day, reply, reply_day FROM wants WHERE id = ? AND user_id = ?')
    .bind(id, userId)
    .first<OwnWantDetail>();
}

/** UTC の日（YYYY-MM-DD）。時刻は持たない。 */
const today = () => new Date().toISOString().slice(0, 10);

/** 運営が進み具合を変える。ない行なら false。変えた日（UTC の日）を残す。 */
export async function setWantStatus(db: D1Database, id: string, status: WantStatus): Promise<boolean> {
  const result = await db.prepare('UPDATE wants SET status = ?, status_day = ? WHERE id = ?').bind(status, today(), id).run();
  return result.meta.changes > 0;
}

/**
 * 運営が返事を書く、直す、消す（DESIGN003）。返事が出るのは本人の「頼んだ物」のページだけなので、アカウントに結んだ物にだけ書ける。
 * 答え：ok（書けた）、unlinked（結んでいない物）、missing（ない行）。
 */
export async function setWantReply(db: D1Database, id: string, reply: string | null): Promise<'ok' | 'unlinked' | 'missing'> {
  const result = await db
    .prepare('UPDATE wants SET reply = ?, reply_day = ? WHERE id = ? AND user_id IS NOT NULL')
    .bind(reply, reply === null ? null : today(), id)
    .run();
  if (result.meta.changes > 0) return 'ok';
  return (await db.prepare('SELECT 1 FROM wants WHERE id = ?').bind(id).first()) ? 'unlinked' : 'missing';
}

export async function listWants(db: D1Database, limit: number, offset: number): Promise<{ wants: WantRow[]; total: number }> {
  const [rows, total] = await db.batch<Record<string, unknown>>([
    // 返事と「結んだ物か」は、運営の画面のために足す。だれが送ったか（user_id）は返さない
    db.prepare(`SELECT ${WANT_COLUMNS.join(', ')}, reply, (user_id IS NOT NULL) AS linked FROM wants ORDER BY created_day DESC, rowid DESC LIMIT ? OFFSET ?`).bind(limit, offset),
    db.prepare('SELECT COUNT(*) AS n FROM wants'),
  ]);
  return { wants: rows.results as unknown as WantRow[], total: Number(total.results[0]?.n ?? 0) };
}
