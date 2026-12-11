// 欲しい物の欄（SOON001）。準備中のページから、欲しい物と、払ってよい値段を受け取る。
//
// - POST /api/want：だれでも送れる（ログインは要らない）。準備中のときだけ受ける。
// - 持つのは、本人が欄に書いた文字と、送った日（UTC の日）、ページの言語だけ。
//   メール、IP、UA、名前は持たない。ログインしていても users.id は付けない（CLAUDE.md 原則6）。
// - 文は文字のまま置く。出すときは、出す側が必ずエスケープする（運営の画面は React、CSV は csvCell）。
// - 1分の窓は束縛 LIMIT_WANT（app.ts）、1日の数は quota.ts の takeWantQuota。
// - 運営の一覧と CSV は review.ts（運営だけ。ほかの人には 404）。

import { Hono } from 'hono';
import type { Env } from './env';
import { isSameOrigin } from './origin';
import { takeWantQuota } from './quota';
import { randomHex } from './session';
import { isSoon } from './siteMode';
import { WANT_COLUMNS, parseWant, type WantRow } from './wantRules';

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

  await c.env.DB.prepare('INSERT INTO wants (id, want, why, now_doing, price_yen, x_handle, lang, created_day) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(randomHex(ID_BYTES), parsed.want, parsed.why, parsed.now_doing, parsed.price_yen, parsed.x_handle, parsed.lang, new Date().toISOString().slice(0, 10))
    .run();
  // ほかの人の答えも、置いた行の番号も返さない
  return c.json({ ok: true }, 201);
});

export async function listWants(db: D1Database, limit: number, offset: number): Promise<{ wants: WantRow[]; total: number }> {
  const [rows, total] = await db.batch<Record<string, unknown>>([
    db.prepare(`SELECT ${WANT_COLUMNS.join(', ')} FROM wants ORDER BY created_day DESC, rowid DESC LIMIT ? OFFSET ?`).bind(limit, offset),
    db.prepare('SELECT COUNT(*) AS n FROM wants'),
  ]);
  return { wants: rows.results as unknown as WantRow[], total: Number(total.results[0]?.n ?? 0) };
}
