// ホームの HTML を Worker で作る（SPEC.md「0」「10」）。作品の一覧は HTML の中の JSON に入る（ssr.ts）。
// 検索に出るための説明、OG、canonical、構造化データもここで入れる（docs/tasks/T016.md「2.6」）。

import type { Context } from 'hono';
import { copy } from '../src/copy';
import { copyFor } from '../src/copies';
import { localeOfPath, localizedPath } from '../src/i18n';
import { CANONICAL_ORIGIN, canonicalUrl } from './cachePolicy';
import { listApprovedWorks } from './catalog';
import type { Env } from './env';
import { landingPage, siteImage } from './pages';
import { getSessionUser } from './session';
import { siteModeOf } from './siteMode';
import { canEnter } from './siteView';
import { renderDocument } from './ssr';

const HOME_URL = canonicalUrl('/');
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
  // 今までの形でないとき（SOON001、DESIGN002）：
  // - 中に入れて、ログインしている人：ハブ（/home）へ送る
  // - 中に入れて、ログインしていない人：入口（LP）
  // - 中に入れない人（"soon" の運営でない人）：準備中のページ
  // 作品の一覧は読まず、HTML にも入れない
  const mode = siteModeOf(c.env);
  if (mode !== 'open') {
    const locale = localeOfPath(c.req.path);
    const { soon, site } = copyFor(locale);
    const inside = await canEnter(c);
    if (inside && (await getSessionUser(c))) {
      const moved = c.redirect(localizedPath(locale, '/home'), 302);
      moved.headers.set('Cache-Control', 'private, no-store');
      return moved;
    }
    const response = await renderDocument(c, {
      inside,
      // ここへ来るのは、ログインしていない人だけ。ログインした人の帯を、端末の控えでは出さない（DESIGN003）
      anon: inside,
      ...(inside ? { page: await landingPage(c) } : {}),
      head: inside ? { title: site.landing.pageTitle, description: site.landing.description, path: '/' } : { title: soon.pageTitle, description: soon.description, path: '/' },
    });
    // / は、人によって答えが違う（ログインしている人は /home へ、"soon" では運営とほかの人で中身も違う）。
    // キャッシュのキーに cookie は入らないので、どれも残さない（cachePolicy.ts）
    response.headers.set('Cache-Control', 'private, no-store');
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
