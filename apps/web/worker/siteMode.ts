// サイトの形の切り替え（SOON001）。wrangler.jsonc の vars.SITE_MODE の1つの値で決まる。
// - "open"：今までの形（UI の作品の場）
// - "soon"（既定）：作り直しのあいだ。運営（users.is_operator）でない人には、準備中のページと欲しい物の欄だけを出す。
//   運営には、新しいサイトの中（LP、作る、商品）を出す。作品、アカウント、R2、D1 の行は消さず、表に出さないだけ
// - "live"：新しいサイトを全員に出す
// 値がない、または知らない値のときは "soon" にする（閉じる側に倒す）。
//
// "open" のほかで通す道は、下の一覧だけ。一覧にない道は、画面なら / へ移し、API なら 503 を返す。
// この中で Worker の束縛を使わない（soonVerdict を e2e がそのまま読むため）。運営かどうかの確かめは worker/siteView.ts。

import { localeOfPath, localizedPath, pathWithoutLocale } from '../src/i18n';

export type SiteMode = 'open' | 'soon' | 'live';

export const siteModeOf = (env: { SITE_MODE?: string }): SiteMode => (env.SITE_MODE === 'open' ? 'open' : env.SITE_MODE === 'live' ? 'live' : 'soon');

/** 今までの形（open）ではないか。作品の道、API、MCP は、"soon" でも "live" でも止まる。 */
export const isSoon = (env: { SITE_MODE?: string }): boolean => siteModeOf(env) !== 'open';

/**
 * 新しい人の登録を止めているか（DESIGN002。12/14 に CEO が決定）。止めるのは、準備中（"soon"）だけ。
 * "live" では、新しい人も GitHub、Google、パスキーで登録できる（登録の作りは今までの物）。"open" は前と同じで開いている。
 */
export const signupClosed = (env: { SITE_MODE?: string }): boolean => siteModeOf(env) === 'soon';

/** 準備中の 503 の本文。短い JSON で、準備中であることだけを伝える。 */
export const SOON_BODY = { error: 'site_preparing', message: 'Ludion is being prepared. This is not available right now.' } as const;

/** 準備中のあいだの /llms.txt。API と MCP が止まっていることを、AI にそのまま伝える。 */
export const SOON_LLMS_TXT = `# Ludion

> Ludion is being prepared. It is becoming a place where an AI designs an electronic product for you, and it is made from a single unit and delivered to you.

The UI works, the API (/api/v1) and the MCP server (/mcp) are not available right now. They answer 503.
`;

/**
 * 準備中のときの、道の扱い。
 * - pass：今のまま通す
 * - redirect：画面の道。その言語の / へ 302
 * - unavailable：API、MCP、作品の取得。503 と短い JSON
 * - llms：準備中の /llms.txt
 * - static：一覧にない GET。静的アセットならそのまま返し、なければ / へ 302（index.ts の後ろの道には渡さない）
 * - inside：新しいサイトの中の画面（ハブ、作る、商品）。"live" では全員に、"soon" では運営にだけ通す。ほかの人は / へ 302
 *
 * mode が "live" のときだけ、新しい登録の道（/signup、/auth/signup/…、/api/signup/handle-check）も通す。
 */
export type SoonVerdict = 'pass' | 'redirect' | 'unavailable' | 'llms' | 'static' | 'inside';

/** 準備中でも出す画面（言語のない道）。退会とプライバシーに関わるものと、今の利用者のログイン。 */
const SOON_PAGES = new Set(['/', '/privacy', '/about', '/terms', '/login', '/account', '/account/delete', '/admin', '/admin/wants', '/admin/products', '/sitemap.xml']);

/** 新しいサイトの中の画面（言語のない道）。運営の画面（/admin…）は上の一覧にあり、道の中で運営かを確かめる。 */
const INSIDE_PAGES = /^\/(?:home|welcome|make|products(?:\/[a-z0-9-]{1,60})?|requests(?:\/[0-9a-f]{32})?|made(?:\/[a-z0-9-]{1,40})?)$/;

/** 準備中は / へ移す画面の道（言語のない道の頭）。 */
const REDIRECT_PREFIXES = ['/p/', '/c/', '/frame/', '/draft-frame/', '/account/', '/admin/', '/download/'];
const REDIRECT_PATHS = new Set(['/signup', '/saved', '/new', '/oauth/authorize']);

/** 作品の取得のうち、画面ではないもの（文字と JSON）。/p/<id>.json、/p/<id>/code、/p/<id>/raw/<file>、/p/<id>/file/<version>/<file> */
const WORK_DATA = /^\/p\/(?:[^/]+\.json|[^/]+\/code|[^/]+\/raw\/[^/]+|[^/]+\/file\/[^/]+\/[^/]+)$/;

const UNAVAILABLE_PREFIXES = ['/api/', '/mcp/', '/oauth/', '/.well-known/oauth-', '/w/', '/draft-thumb/', '/auth/signup/'];
const UNAVAILABLE_PATHS = new Set(['/api', '/mcp', '/oauth', '/auth/signup']);

const startsWithAny = (path: string, prefixes: readonly string[]) => prefixes.some((prefix) => path.startsWith(prefix));

/** 準備中でも通す API。本人の情報、アカウント（退会を含む）、欲しい物、運営の一覧、管理の口。 */
function isOpenApi(method: string, path: string): boolean {
  if (path === '/api/me') return method === 'GET' || method === 'HEAD';
  if (path === '/api/want') return method === 'POST';
  // AI の鍵の新しい発行は止める。消すのは通す
  if (path === '/api/account/ai-keys') return false;
  // 自分の公開の作品の一覧は、作品の取得
  if (path === '/api/account/works') return false;
  if (path === '/api/account' || path.startsWith('/api/account/')) return true;
  if (path === '/api/review/wants' || path === '/api/review/wants.csv') return method === 'GET' || method === 'HEAD';
  // 進み具合を変える、返事を書く（運営だけ。worker/review.ts）
  if (/^\/api\/review\/wants\/[0-9a-f]{32}\/(?:status|reply)$/.test(path)) return method === 'POST';
  // 商品の棚の出し入れ（運営だけ。worker/products.ts）
  if (path === '/api/review/products') return true;
  // 管理トークンの口（ld upload、取り下げ）。運営だけが使い、表には出ない
  if (path.startsWith('/api/admin/')) return true;
  return false;
}

/** "live" のときだけ通す、新しい登録の道。 */
function isSignupPath(read: boolean, pathname: string): boolean {
  if (pathname === '/api/signup/handle-check') return read;
  if (pathname === '/auth/signup' || pathname.startsWith('/auth/signup/')) return true;
  return read && pathWithoutLocale(pathname) === '/signup';
}

export function soonVerdict(method: string, pathname: string, mode: Exclude<SiteMode, 'open'> = 'soon'): SoonVerdict {
  const read = method === 'GET' || method === 'HEAD';
  if (mode === 'live' && isSignupPath(read, pathname)) return 'pass';
  // API とログインの道には言語がない。画面の道だけ、言語を外して見る
  if (pathname === '/api' || pathname.startsWith('/api/')) return isOpenApi(method, pathname) ? 'pass' : 'unavailable';
  if (startsWithAny(pathname, UNAVAILABLE_PREFIXES) || UNAVAILABLE_PATHS.has(pathname)) {
    // 許可の画面（GET /oauth/authorize）だけは人が開くので、/ へ移す
    return read && REDIRECT_PATHS.has(pathname) ? 'redirect' : 'unavailable';
  }
  // ログインの道（GitHub、Google、パスキー、ログアウト）。新しい人を作る所は、それぞれの道の中で止める
  if (pathname.startsWith('/auth/')) return 'pass';
  // 自分のアバター。アカウントのページが出す
  if (pathname.startsWith('/files/creators/')) return read ? 'pass' : 'unavailable';
  if (!read) return 'unavailable';

  if (pathname === '/llms.txt') return 'llms';
  const path = pathWithoutLocale(pathname);
  // '/en/' は '/en' へ送り直す今の道に渡す
  if (SOON_PAGES.has(path) || pathname === '/en/') return 'pass';
  if (INSIDE_PAGES.test(path)) return 'inside';
  if (WORK_DATA.test(path)) return 'unavailable';
  if (REDIRECT_PATHS.has(path) || startsWithAny(path, REDIRECT_PREFIXES)) return 'redirect';
  return 'static';
}

/** 準備中に移す先。英語の道は英語の / へ。 */
export const soonHome = (pathname: string): string => localizedPath(localeOfPath(pathname), '/');
