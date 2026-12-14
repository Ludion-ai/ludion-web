// 商品の棚（SOON001）。新しいサイトの「商品」（/products、/products/<id>）に並べる物。
//
// - 並べるのは運営だけ（POST /api/review/products。運営かどうかは review.ts の頭で確かめる）。
// - 架空の商品を作らない（CLAUDE.md 原則10）。棚は空から始まり、運営が本当に出す物だけを入れる。
// - 注文、支払い、カートはない。値段は目安として出すだけ。
// - 文は文字のまま置く。出すときは React が文字として出す（タグは動かない）。

import { Hono } from 'hono';
import type { Product, ProductDraft } from '../src/data/pages';
import type { Locale } from '../src/i18n';
import type { Env } from './env';

const MAX_JSON_BYTES = 32 * 1024;
export const PRODUCT_ID = /^[a-z0-9](?:[a-z0-9-]{0,58}[a-z0-9])?$/;
export const PRODUCT_LIMITS = { name: 80, tagline: 160, body: 4000, priceMax: 10_000_000, sortMax: 9999 } as const;

const COLUMNS = 'id, name, tagline, body, price_yen, name_en, tagline_en, body_en, status, sort';

type Row = { id: string; name: string; tagline: string | null; body: string | null; price_yen: number | null; name_en: string | null; tagline_en: string | null; body_en: string | null; status: string; sort: number };

/** その言語で見せる形。英語の文がなければ日本語の文を出す。 */
function shown(row: Row, locale: Locale): Product {
  const en = locale === 'en';
  return {
    id: row.id,
    name: (en && row.name_en) || row.name,
    tagline: (en && row.tagline_en) || row.tagline,
    body: (en && row.body_en) || row.body,
    price_yen: row.price_yen,
  };
}

/** 棚に並んでいる商品。並べる順、同じなら名前の順。 */
export async function listProducts(db: D1Database, locale: Locale): Promise<Product[]> {
  const { results } = await db.prepare(`SELECT ${COLUMNS} FROM products WHERE status = 'listed' ORDER BY sort, id`).all<Row>();
  return results.map((row) => shown(row, locale));
}

/** 棚に並んでいる1つ。並んでいなければ null（下書きは、ない商品と同じ）。 */
export async function getProduct(db: D1Database, id: string, locale: Locale): Promise<Product | null> {
  if (!PRODUCT_ID.test(id)) return null;
  const row = await db.prepare(`SELECT ${COLUMNS} FROM products WHERE id = ? AND status = 'listed'`).bind(id).first<Row>();
  return row && shown(row, locale);
}

const lengthOf = (text: string) => [...text].length;

/** 任意の文。空は null。長すぎるか、文字でなければ undefined。 */
function optionalText(value: unknown, max: number): string | null | undefined {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') return undefined;
  const text = value.trim();
  if (text === '') return null;
  return lengthOf(text) <= max ? text : undefined;
}

/** 運営が送った商品を確かめる。だめな項目の名前を返す。 */
export function parseProduct(body: Record<string, unknown>): ProductDraft | { field: string } {
  if (typeof body.id !== 'string' || !PRODUCT_ID.test(body.id)) return { field: 'id' };
  const name = optionalText(body.name, PRODUCT_LIMITS.name);
  if (!name) return { field: 'name' };
  const texts: Record<'tagline' | 'body' | 'name_en' | 'tagline_en' | 'body_en', string | null> = { tagline: null, body: null, name_en: null, tagline_en: null, body_en: null };
  const limits = { tagline: PRODUCT_LIMITS.tagline, body: PRODUCT_LIMITS.body, name_en: PRODUCT_LIMITS.name, tagline_en: PRODUCT_LIMITS.tagline, body_en: PRODUCT_LIMITS.body } as const;
  for (const field of Object.keys(texts) as (keyof typeof texts)[]) {
    const text = optionalText(body[field], limits[field]);
    if (text === undefined) return { field };
    texts[field] = text;
  }
  let price: number | null = null;
  if (body.price_yen !== undefined && body.price_yen !== null && body.price_yen !== '') {
    if (typeof body.price_yen !== 'number' || !Number.isInteger(body.price_yen) || body.price_yen < 0 || body.price_yen > PRODUCT_LIMITS.priceMax) return { field: 'price_yen' };
    price = body.price_yen;
  }
  let sort = 0;
  if (body.sort !== undefined && body.sort !== null && body.sort !== '') {
    if (typeof body.sort !== 'number' || !Number.isInteger(body.sort) || body.sort < 0 || body.sort > PRODUCT_LIMITS.sortMax) return { field: 'sort' };
    sort = body.sort;
  }
  if (body.status !== 'draft' && body.status !== 'listed') return { field: 'status' };
  return { id: body.id, name, ...texts, price_yen: price, sort, status: body.status };
}

/** 運営の口。review.ts が /api/review/products に載せる（運営かどうかと Origin は、そこで確かめ済み）。 */
export const productAdmin = new Hono<{ Bindings: Env }>();

/** 下書きも含めた全部。 */
productAdmin.get('/', async (c) => {
  const { results } = await c.env.DB.prepare(`SELECT ${COLUMNS} FROM products ORDER BY sort, id`).all<Row>();
  return c.json({ products: results });
});

/** 1つ置く。同じ id があれば直す。消す口は作らない（棚から下ろすときは draft に戻す）。 */
productAdmin.post('/', async (c) => {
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
  const parsed = parseProduct(body as Record<string, unknown>);
  if ('field' in parsed) return c.json({ error: 'invalid', field: parsed.field }, 400);
  const today = new Date().toISOString().slice(0, 10);
  await c.env.DB.prepare(
    `INSERT INTO products (id, name, tagline, body, price_yen, name_en, tagline_en, body_en, status, sort, created_day, updated_day)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?11)
     ON CONFLICT (id) DO UPDATE SET name = ?2, tagline = ?3, body = ?4, price_yen = ?5, name_en = ?6, tagline_en = ?7, body_en = ?8, status = ?9, sort = ?10, updated_day = ?11`,
  )
    .bind(parsed.id, parsed.name, parsed.tagline, parsed.body, parsed.price_yen, parsed.name_en, parsed.tagline_en, parsed.body_en, parsed.status, parsed.sort, today)
    .run();
  return c.json({ ok: true });
});
