// 新しいサイトの中に入れる人かを決める（SOON001。形の決まりは worker/siteMode.ts）。
// - "live"：だれでも入れる
// - "soon"：運営（users.is_operator のセッション）だけが入れる。ほかの人には準備中のページ
// - "open"：新しいサイトの中はない
// 人によって答えが変わるので、これを使って描いた応答はキャッシュしない（道の側で private, no-store を付ける）。

import type { Context } from 'hono';
import type { Env } from './env';
import { getSessionUser } from './session';
import { siteModeOf } from './siteMode';

export async function canEnter(c: Context<{ Bindings: Env }>): Promise<boolean> {
  const mode = siteModeOf(c.env);
  if (mode === 'live') return true;
  if (mode === 'open') return false;
  return (await getSessionUser(c))?.isOperator === true;
}
