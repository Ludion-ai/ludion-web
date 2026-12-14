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
  status: WantStatus;
  /** 運営の返事（DESIGN003）。運営の一覧にだけ足す。CSV には入れない */
  reply?: string | null;
  /** 本人のアカウントに結んだ物か（だれかは返さない）。返事を書けるのは、結んだ物だけ */
  linked?: 0 | 1;
}

/**
 * 進み具合（DESIGN002）。運営が手で変える。起きた順に並べる。
 * received（受け取った）、read（運営が読んだ）、designing（設計している）、making（作っている）、shipped（送った）
 */
export const WANT_STATUSES = ['received', 'read', 'designing', 'making', 'shipped'] as const;
export type WantStatus = (typeof WANT_STATUSES)[number];
export const isWantStatus = (value: unknown): value is WantStatus => (WANT_STATUSES as readonly unknown[]).includes(value);

/** 本人のハブと一覧に返す1件。書いた文、送った日、進み具合、進み具合が変わった日、返事が届いた日（返事の文は、1件の口でだけ返す。DESIGN004）。 */
export interface OwnWant {
  id: string;
  want: string;
  created_day: string;
  status: WantStatus;
  status_day: string | null;
  reply_day: string | null;
}
/**
 * 本人の「頼んだ物」の1件のページに返す中身（DESIGN003）。本人が書いた物の全部と、進み具合が変わった日、運営の返事。
 * ほかの人には、どの道でも返さない。
 */
export interface OwnWantDetail extends OwnWant {
  why: string | null;
  now_doing: string | null;
  price_yen: number | null;
  x_handle: string | null;
  reply: string | null;
}
/** 運営の返事の字の数の上限。 */
export const REPLY_MAX = 1000;

/** 運営の返事を読む。空は「消す」。字でない、長すぎる、読めない字（NUL）は null。 */
export function parseReply(value: unknown): { reply: string | null } | null {
  if (typeof value !== 'string') return null;
  const text = value.replace(/\r\n?/g, '\n').trim();
  if (text.includes('\u0000') || [...text].length > REPLY_MAX) return null;
  return { reply: text === '' ? null : text };
}

/** 本人のハブに返す数の上限（新しい順）。 */
export const OWN_WANTS_MAX = 50;

/** 運営の一覧に1回で返す数。 */
export const WANT_PAGE = 200;
/** CSV に入れる数の上限（Worker のメモリーに収める）。 */
export const WANT_CSV_MAX = 20000;

/** 運営の一覧と CSV の列。だれが送ったか（user_id）は入れない。 */
export const WANT_COLUMNS = ['id', 'created_day', 'lang', 'want', 'why', 'now_doing', 'price_yen', 'x_handle', 'status'] as const;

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
