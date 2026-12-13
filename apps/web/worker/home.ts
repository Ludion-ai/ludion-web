// ホームの HTML を Worker で作る（SPEC.md「0」「10」）。作品の一覧は HTML の中の JSON に入る（ssr.ts）。
// 検索に出るための説明、OG、canonical、構造化データもここで入れる（docs/tasks/T016.md「2.6」）。

import type { Context } from 'hono';
import { copy } from '../src/copy';
import { copyFor, localeOfPath } from '../src/i18n';
import { CANONICAL_ORIGIN, canonicalUrl } from './cachePolicy';
import { listApprovedWorks } from './catalog';
import type { Env } from './env';
import { siteImage } from './pages';
import { listProducts } from './products';
import { siteModeOf } from './siteMode';
import { canEnter } from './siteView';
import { renderDocument } from './ssr';

const HOME_URL = canonicalUrl('/');
/** LP に見せる商品の数。 */
const LANDING_PRODUCTS = 3;

/** 検索エンジンに、サイトの名前と運営を伝える。 */
const STRUCTURED_DATA = [
  { '@context': 'https://schema.org', '@type': 'WebSite', name: copy.brand, url: HOME_URL },
  {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: copy.brand,
    url: HOME_URL,
    logo: `${CANONICAL_ORIGIN}/logo.png`,
    sameAs: ['https://x.com/Lattice_Node'],
  },
];

export async function renderHome(c: Context<{ Bindings: Env }>): Promise<Response> {
  // 今までの形でないとき（SOON001）：中に入れる人には新しいサイトの入口（LP）、ほかの人には準備中のページ。作品の一覧は読まず、HTML にも入れない
  const mode = siteModeOf(c.env);
  if (mode !== 'open') {
    const { soon, site } = copyFor(localeOfPath(c.req.path));
    const inside = await canEnter(c);
    const response = await renderDocument(c, {
      inside,
      // LP には、棚の先頭の商品を少しだけ見せる（運営が棚に並べたものだけ。なければ出さない）
      ...(inside ? { page: { kind: 'landing' as const, products: (await listProducts(c.env.DB, localeOfPath(c.req.path))).slice(0, LANDING_PRODUCTS), hero: c.env.LANDING_HERO === 'b' ? ('b' as const) : ('a' as const) } } : {}),
      head: inside ? { title: site.landing.pageTitle, description: site.landing.description, path: '/' } : { title: soon.pageTitle, description: soon.description, path: '/' },
    });
    // "soon" の / は、運営とほかの人で中身が違う。キャッシュのキーに cookie は入らないので、どちらも残さない（cachePolicy.ts）
    if (mode === 'soon') response.headers.set('Cache-Control', 'private, no-store');
    return response;
  }
  const { home } = copyFor(localeOfPath(c.req.path));
  return renderDocument(c, {
    works: await listApprovedWorks(c.env.DB),
    head: {
      title: home.pageTitle,
      description: home.description,
      image: siteImage(c),
      path: '/',
      jsonLd: STRUCTURED_DATA,
    },
  });
}
