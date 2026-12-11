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
import { NOW_DOING, WANT_LIMITS_TEXT, type NowDoing } from '../src/lib/want';

const MAX_JSON_BYTES = 16 * 1024;
const ID_BYTES = 16;

export interface WantInput {
  want: string;
  why: string | null;
  now_doing: NowDoing | null;
  price_yen: number | null;
  x_handle: string | null;
  lang: 'ja' | 'en';
}

/** 文字の数（見た目の字に近い数え方。絵文字などの組は1字より多く数えることがある）。 */
const lengthOf = (text: string) => [...text].length;

/** 任意の文。空は null。長すぎるか、文字でなければ undefined。 */
function optionalText(value: unknown, max: number): string | null | undefined {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') return undefined;
  const text = value.trim();
  if (text === '') return null;
  return lengthOf(text) <= max ? text : undefined;
}

/** 欄の中身を確かめる。だめな項目の名前を返す。 */
export function parseWant(body: Record<string, unknown>): WantInput | { field: string } {
  if (typeof body.want !== 'string') return { field: 'want' };
  const want = body.want.trim();
  if (want === '' || lengthOf(want) > WANT_LIMITS_TEXT.want) return { field: 'want' };

  const why = optionalText(body.why, WANT_LIMITS_TEXT.why);
  if (why === undefined) return { field: 'why' };

  let nowDoing: NowDoing | null = null;
  if (body.now_doing !== undefined && body.now_doing !== null && body.now_doing !== '') {
    if (typeof body.now_doing !== 'string' || !(NOW_DOING as readonly string[]).includes(body.now_doing)) return { field: 'now_doing' };
    nowDoing = body.now_doing as NowDoing;
  }

  let price: number | null = null;
  if (body.price_yen !== undefined && body.price_yen !== null && body.price_yen !== '') {
    if (typeof body.price_yen !== 'number' || !Number.isInteger(body.price_yen) || body.price_yen < 0 || body.price_yen > WANT_LIMITS_TEXT.priceMax) return { field: 'price_yen' };
    price = body.price_yen;
  }

  // X のハンドル。頭の @ は外して持つ。X の決まり（英数字と _、15字まで）に合うものだけ
  let handle: string | null = null;
  if (body.x_handle !== undefined && body.x_handle !== null && body.x_handle !== '') {
    if (typeof body.x_handle !== 'string') return { field: 'x_handle' };
    const text = body.x_handle.trim().replace(/^@/, '');
    if (text !== '') {
      if (!/^[A-Za-z0-9_]{1,15}$/.test(text)) return { field: 'x_handle' };
      handle = text;
    }
  }

  return { want, why, now_doing: nowDoing, price_yen: price, x_handle: handle, lang: body.lang === 'en' ? 'en' : 'ja' };
}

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

export interface WantRow {
  id: string;
  want: string;
  why: string | null;
  now_doing: string | null;
  price_yen: number | null;
  x_handle: string | null;
  lang: string;
  created_day: string;
}

/** 運営の一覧に1回で返す数。 */
export const WANT_PAGE = 200;
/** CSV に入れる数の上限（Worker のメモリーに収める）。 */
export const WANT_CSV_MAX = 20000;

export const WANT_COLUMNS = ['id', 'created_day', 'lang', 'want', 'why', 'now_doing', 'price_yen', 'x_handle'] as const;

export async function listWants(db: D1Database, limit: number, offset: number): Promise<{ wants: WantRow[]; total: number }> {
  const [rows, total] = await db.batch<Record<string, unknown>>([
    db.prepare(`SELECT ${WANT_COLUMNS.join(', ')} FROM wants ORDER BY created_day DESC, rowid DESC LIMIT ? OFFSET ?`).bind(limit, offset),
    db.prepare('SELECT COUNT(*) AS n FROM wants'),
  ]);
  return { wants: rows.results as unknown as WantRow[], total: Number(total.results[0]?.n ?? 0) };
}

/**
 * CSV の1つの値。いつも " で囲み、中の " は2つにする。
 * 表計算ソフトが式として読む頭の文字（= + - @、タブ、改行）には、頭に ' を足して、式として動かないようにする。
 */
export function csvCell(value: string | number | null): string {
  if (value === null) return '""';
  if (typeof value === 'number') return String(value);
  const safe = /^[=+\-@\t\r\n]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function wantsCsv(rows: WantRow[]): string {
  const lines = [WANT_COLUMNS.join(','), ...rows.map((row) => WANT_COLUMNS.map((column) => csvCell(row[column])).join(','))];
  // 頭の BOM は、Excel が UTF-8 として開くため
  return `﻿${lines.join('\r\n')}\r\n`;
}
