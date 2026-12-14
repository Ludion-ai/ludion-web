// 「作る」から送った物の控え（SOON001）。この端末のブラウザにだけ残す。サーバーには送らない。
// 欲しい物の行は、だれが送ったかと結ばない（worker/want.ts）。だから、送った本人が後で見返せる所は、ここだけ。

const KEY = 'ld-sent-wants';
/** 残す数。古いものから外す。 */
export const SENT_MAX = 20;

export interface SentWant {
  want: string;
  price_yen: number | null;
  /** 送った日（端末の日付。YYYY-MM-DD） */
  day: string;
}

const isSent = (value: unknown): value is SentWant => {
  if (typeof value !== 'object' || value === null) return false;
  const item = value as Record<string, unknown>;
  return typeof item.want === 'string' && (item.price_yen === null || typeof item.price_yen === 'number') && typeof item.day === 'string';
};

/** 控えを読む。新しい順。読めない端末（保存が使えない設定など）では空。 */
export function readSent(): SentWant[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? list.filter(isSent).slice(0, SENT_MAX) : [];
  } catch {
    return [];
  }
}

/** 控えの先頭に足す。残せなくても、送ること自体は止めない。 */
export function addSent(sent: Pick<SentWant, 'want' | 'price_yen'>): SentWant[] {
  const now = new Date();
  const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const list = [{ want: sent.want, price_yen: sent.price_yen, day }, ...readSent()].slice(0, SENT_MAX);
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // 残せない端末では、控えなしで続ける
  }
  return list;
}

/** 控えを全部消す（この端末の中だけ）。 */
export function clearSent(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // 何もしない
  }
}
