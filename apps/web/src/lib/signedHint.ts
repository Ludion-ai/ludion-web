// ログインした人の印（DESIGN003）。html の data-signed と、この端末の控え（localStorage の1つの値）。
// HTML は人によって変えないので、ログインした人の帯（ドック）は、この印で出し分ける。
// 控えがあると、次のページでは、React が載る前から帯が出る（worker/ssr.ts が head に入れる小さな台本が読む）。
// 置くのは「ログインしていた」という1つの印だけ。だれかは置かない。サーバーへは送らない。ログアウトと退会の後は、次の答え（/api/me）で消える。

import { SIGNED_KEY } from './signedKey';

export function markSigned(signed: boolean): void {
  if (signed) document.documentElement.setAttribute('data-signed', '1');
  else document.documentElement.removeAttribute('data-signed');
  try {
    if (signed) localStorage.setItem(SIGNED_KEY, '1');
    else localStorage.removeItem(SIGNED_KEY);
  } catch {
    // 置けないブラウザでは、ページごとに、答えが来てから帯が出る
  }
}
