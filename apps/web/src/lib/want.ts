// 欲しい物の欄（SOON001）。画面と Worker（worker/want.ts）が同じ決まりを読む。

/** 「今はどうしているか」の選び方。がまんしている、代わりの物を使っている、自分で作った、その他。 */
export const NOW_DOING = ['enduring', 'substitute', 'made', 'other'] as const;
export type NowDoing = (typeof NOW_DOING)[number];

/** 欄の上限。文は字の数、値段は円。 */
export const WANT_LIMITS_TEXT = { want: 1000, why: 1000, priceMax: 1_000_000 } as const;

export type WantForm = { want: string; why: string; now_doing: NowDoing | ''; price_yen: number | null; x_handle: string; lang: 'ja' | 'en' };

export type WantAnswer = 'ok' | 'invalid' | 'limited' | 'failed';

/** 欄を送る。中身は本文だけに入れ、URL には入れない（URL は GA4 に届くため）。 */
export async function postWant(form: WantForm): Promise<WantAnswer> {
  const response = await fetch('/api/want', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...form, now_doing: form.now_doing || null }),
  });
  if (response.status === 201) return 'ok';
  if (response.status === 400 || response.status === 413) return 'invalid';
  if (response.status === 429) return 'limited';
  return 'failed';
}

/** 進み具合（worker/wantRules.ts の WANT_STATUSES と同じ順）。運営が手で変える。 */
export const WANT_STATUSES = ['received', 'read', 'designing', 'making', 'shipped'] as const;
export type WantStatus = (typeof WANT_STATUSES)[number];

export type WantRow = { id: string; created_day: string; lang: string; want: string; why: string | null; now_doing: string | null; price_yen: number | null; x_handle: string | null; reply?: string | null; linked?: 0 | 1; status: WantStatus };

/** 本人のハブに出す1件（DESIGN002）。 */
export type OwnWant = { id: string; want: string; created_day: string; status: WantStatus };

/** 自分が頼んだ物。ログインしていなければ null。 */
export async function fetchOwnWants(): Promise<OwnWant[] | null> {
  const response = await fetch('/api/account/wants');
  if (!response.ok) return null;
  return ((await response.json()) as { wants: OwnWant[] }).wants;
}

/** 本人の「頼んだ物」の1件のページの中身（DESIGN003。worker/wantRules.ts の OwnWantDetail と同じ形）。 */
export type OwnWantDetail = OwnWant & { why: string | null; now_doing: string | null; price_yen: number | null; x_handle: string | null; status_day: string | null; reply: string | null; reply_day: string | null };

/** 自分が頼んだ物の1件。自分の物でない、ない、ログインしていないときは 'missing'。読めなかったときは null。 */
export async function fetchOwnWant(id: string): Promise<OwnWantDetail | 'missing' | null> {
  const response = await fetch(`/api/account/wants/${encodeURIComponent(id)}`);
  if (response.ok) return ((await response.json()) as { want: OwnWantDetail }).want;
  // 読まない応答は、中身を捨てて閉じる（開いたままだと、通信が終わらない）
  await response.body?.cancel();
  return response.status === 404 || response.status === 401 ? 'missing' : null;
}

/** 運営が、返事を置く（空は、消す）。答え：ok、unlinked（アカウントに結んでいない物）、failed。 */
export async function postWantReply(id: string, reply: string): Promise<'ok' | 'unlinked' | 'failed'> {
  const response = await fetch(`/api/review/wants/${encodeURIComponent(id)}/reply`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reply }) });
  if (response.ok) return 'ok';
  return response.status === 409 ? 'unlinked' : 'failed';
}

/** 自分が頼んだ物を1つ取り消す。 */
export async function cancelOwnWant(id: string): Promise<boolean> {
  const response = await fetch(`/api/account/wants/${encodeURIComponent(id)}`, { method: 'DELETE' });
  return response.status === 204;
}

/** 運営が、進み具合を変える。 */
export async function postWantStatus(id: string, status: WantStatus): Promise<boolean> {
  const response = await fetch(`/api/review/wants/${encodeURIComponent(id)}/status`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) });
  return response.ok;
}

/** 運営の一覧。運営でなければ null（Worker は 404 を返す）。 */
export async function fetchWants(offset = 0): Promise<{ wants: WantRow[]; total: number } | null> {
  const response = await fetch(`/api/review/wants?offset=${offset}`);
  if (!response.ok) return null;
  return (await response.json()) as { wants: WantRow[]; total: number };
}

export const WANTS_CSV_URL = '/api/review/wants.csv';

/** 運営の返事の字の数の上限（worker/wantRules.ts の REPLY_MAX と同じ）。 */
export const REPLY_MAX = 1000;
