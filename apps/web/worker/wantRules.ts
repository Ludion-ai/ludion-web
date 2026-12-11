// 欲しい物の欄の決まり（SOON001）：中身の確かめ、列の並び、CSV の作り方。
// Worker の束縛を使わない（e2e がそのまま読むため）。道は worker/want.ts。

import { NOW_DOING, WANT_LIMITS_TEXT, type NowDoing } from '../src/lib/want';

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
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
