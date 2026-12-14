// 作品のページ（/p/:id）と作り手のページ（/c/:handle）を Worker で描く（docs/tasks/T007.md「1」「2」）。
// 数は描画のときに D1 から入れる。作品のコードは R2 から読み、コピー用の文字列だけをページに入れる。ページの中では動かさない。

import { authorBackground, buildCopySnippet, creditText, remixCreditText } from '@ludion/render';
import { STILL_SIZES, stillFileName } from '@ludion/rules';
import type { Context } from 'hono';
import type { CreatorProfile, WallStill } from '../src/data/pages';
import type { Work } from '../src/data/works';
import { copyFor, localeOfPath, localizedPath } from '../src/i18n';
import { isWallpaper } from '../src/lib/homeQuery';
import { MADE, madeOf } from '../src/made';
import { shareOrigin } from './cachePolicy';
import { isGoogleAvailable, isPasskeyAvailable } from './methods';
import { safeNext } from './loginFlow';
import { findMovedCreator, getApprovedWork, getCreator, getCreatorTotals, getPrivateWork, listApprovedWorks, listCreatorWorks } from './catalog';
import type { Env } from './env';
import { canPost, draftFrameUrls, loadRevisionFiles, ownedWork, privateCurrentRevision, revisionFile } from './revisions';
import { getSessionUser } from './session';
import { getProduct, listProducts } from './products';
import { isSoon, signupClosed, siteModeOf } from './siteMode';
import { renderDocument } from './ssr';
import { loadOutline } from './outline';
import { buildAbout, buildTree, loadHistory } from './workAbout';
import { isWorkFileName } from './workFile';

type PageContext = Context<{ Bindings: Env }>;

const copyOf = (c: PageContext) => copyFor(localeOfPath(c.req.path));

const ogImage = (c: PageContext, work: Pick<Work, 'id' | 'version'>) => `${shareOrigin(c.req.url)}/w/${work.id}/${work.version}/og.png`;

export const renderNotFound = (c: PageContext) =>
  renderDocument(c, { page: { kind: 'not-found' }, head: { title: copyOf(c).notFound.pageTitle }, status: 404 });

/** 自分だけの作品の応答の頭（docs/tasks/T036.md「2」）。どの層にも残さず、次のページの参照元にも住所を残さない。 */
const PRIVATE_HEADERS = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex' };

/**
 * 作品の今の版と、その「コピーされるコード」。作品のページの「コードをコピー」と /p/:id/code は、この同じ文字列を出す。
 * 承認済みの作品はだれにでも。自分だけの作品（docs/tasks/T036.md）は持ち主にだけ返し、ほかの人（運営も）には null（ない作品と同じ 404）。
 */
async function loadWork(c: PageContext) {
  const db = c.env.DB;
  const id = c.req.param('id') ?? '';
  const approved = await getApprovedWork(db, id);
  let found: { work: Work; creator: CreatorProfile; creatorId: string; prefix: string; private: { revisionId: string } | null } | null = approved && { ...approved, private: null };
  if (!found) {
    // 公開されていない作品だけ、cookie を読む。公開の作品のページは人によって変えない（キャッシュするため）
    const user = await getSessionUser(c);
    const revision = user && (await privateCurrentRevision(db, id, user));
    const own = revision && (await getPrivateWork(db, id, user.id));
    found = revision && own ? { ...own, prefix: revision.r2_prefix, private: { revisionId: revision.id } } : null;
  }
  const files = found && (await loadRevisionFiles(c.env.PARTS, found.prefix));
  if (!found || !files) return null;
  const { creator } = found;
  // リミックスは2行目に元の作品のクレジット行（docs/tasks/T033.md B4）。remix_of から作るので、作り手がコードから消しても残る。
  // 元が取り下げられていても、自分だけになっていても残す（docs/tasks/T036.md「4」）
  const source = await db
    .prepare(`SELECT o.id, o.title, o.status, oc.handle FROM works w JOIN works o ON o.id = w.remix_of JOIN creators oc ON oc.id = o.creator_id WHERE w.id = ?`)
    .bind(found.work.id)
    .first<{ id: string; title: string; status: string; handle: string }>();
  const snippet = buildCopySnippet(
    { ...files, meta: { ...files.meta, creator: creator.handle } },
    { handle: creator.handle, name: creator.name, kind: creator.kind, x_url: creator.x_url, site_url: creator.site_url },
    source && { id: source.id, handle: source.handle },
  );
  // 帯には、公開されている元だけを出す。そうでなければ題も作者も出さない
  const band = source ? (source.status === 'approved' ? { id: source.id, title: source.title, handle: source.handle } : { hidden: true as const }) : null;
  return { ...found, files, snippet, source: band, creditSource: source && { id: source.id, handle: source.handle } };
}

/**
 * 壁紙の静止画（WALL002）。ld upload が公開の版と一緒に置いたものだけ。R2 にあるかを見て、ある大きさだけを返す。
 * 投稿（/new）の壁紙や自分だけの作品には置かれないので、空になる（シートに「静止画で使う」を出さない）。
 */
async function wallStills(bucket: R2Bucket, work: Work, prefix: string): Promise<WallStill[]> {
  if (!isWallpaper(work)) return [];
  const found = await Promise.all(STILL_SIZES.map((size) => bucket.head(revisionFile(prefix, stillFileName(size)))));
  return STILL_SIZES.filter((_, i) => found[i]).map((size) => ({
    width: size.width,
    height: size.height,
    url: `/w/${encodeURIComponent(work.id)}/${encodeURIComponent(work.version)}/${stillFileName(size)}`,
  }));
}

const PLAIN_TEXT = { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' };

/**
 * 作品の「コピーされるコード」を文字のまま返す（docs/tasks/T031.md「1」）。リミックスの指示文が、コードの全文の代わりにこの URL を渡す。
 * 人によって変えない。開いても数えない（数えるのは、指示文をコピーしたとき）。自分だけの作品は持ち主にだけ返し、残さない。
 */
export async function renderWorkCode(c: PageContext): Promise<Response> {
  const loaded = await loadWork(c);
  if (!loaded) return new Response('Not found\n', { status: 404, headers: PLAIN_TEXT });
  return new Response(loaded.snippet, { headers: loaded.private ? { ...PLAIN_TEXT, ...PRIVATE_HEADERS } : PLAIN_TEXT });
}

export async function renderWorkPage(c: PageContext): Promise<Response> {
  const db = c.env.DB;
  // 公開の作品はだれにでも。自分だけの作品（docs/tasks/T036.md）は持ち主にだけ描く
  const loaded = await loadWork(c);
  if (!loaded) {
    // 公開していない作品は、持ち主にだけ、その下書きの画面（/new?work=）へ進める。AI の口が返す url（docs/tasks/T037.md「2」）。
    // ほかの人には、ない作品と同じ 404。302 も 404 もキャッシュしない（cachePolicy.ts は 200 だけ）
    const id = c.req.param('id') ?? '';
    const user = /^[a-z0-9-]{1,60}$/.test(id) ? await getSessionUser(c) : null;
    const own = user ? await ownedWork(db, id) : null;
    if (user && own?.owner_id === user.id) return c.redirect(`${localizedPath(localeOfPath(c.req.path), '/new')}?work=${encodeURIComponent(id)}`);
    return renderNotFound(c);
  }

  const { work, creator, files, snippet, source, creditSource } = loaded;
  // 行の住所の道（/p/<id>/code/<file>）：その版にないファイルの名前は、ないページ
  const openFile = c.req.param('file');
  if (openFile !== undefined && !(isWorkFileName(openFile) && (typeof files.document === 'string' ? openFile === 'index.html' : openFile !== 'index.html' && (openFile !== 'part.js' || typeof files.js === 'string')))) {
    return renderNotFound(c);
  }
  // 「この作品について」は地図から（WS003）。地図は版ごとに置き場にあり、なければここで作って置く（worker/outline.ts）
  const [outline, history] = await Promise.all([
    loadOutline(c.env.PARTS, loaded.prefix, async () => files),
    loadHistory(db, work.id, loaded.private !== null),
  ]);
  // 作品のページから行き止まりをなくす（docs/tasks/T018.md「1」）。同じ作者が先で、それぞれ Popular の順
  const rest = (await listApprovedWorks(db)).filter((other) => other.id !== work.id);

  const response = await renderDocument(c, {
    page: {
      kind: 'work',
      work,
      creator,
      more: rest.filter((other) => other.creator.handle === creator.handle),
      others: rest.filter((other) => other.creator.handle !== creator.handle),
      snippet,
      background: authorBackground(files.css),
      source,
      private: loaded.private && { frames: draftFrameUrls(loaded.private.revisionId) },
      stills: loaded.private ? [] : await wallStills(c.env.PARTS, work, loaded.prefix),
      about: outline && buildAbout(outline),
      tree: outline && buildTree(outline),
      credit: [creditText(creator.handle, work.id), ...(creditSource ? [remixCreditText(creditSource)] : [])],
      versions: history.versions,
      lineage: history.lineage,
    },
    // 自分だけの作品には共有の画像と canonical を付けない（公開の道からは見えない）
    head: loaded.private
      ? { title: copyOf(c).work.pageTitle(work.title || copyOf(c).post.untitled, creator.handle) }
      : { title: copyOf(c).work.pageTitle(work.title, creator.handle), image: ogImage(c, work), path: `/p/${encodeURIComponent(work.id)}` },
  });
  if (loaded.private) for (const [name, value] of Object.entries(PRIVATE_HEADERS)) response.headers.set(name, value);
  return response;
}

/** ログインの画面。ログイン済みなら戻り先へ。使える手段はサイトの設定で決まり、人では変わらない。キャッシュしない。 */
export async function renderLoginPage(c: PageContext): Promise<Response> {
  if (await getSessionUser(c)) {
    const next = c.req.query('next');
    return c.redirect(next ? safeNext(next) : localizedPath(localeOfPath(c.req.path), '/'));
  }
  return renderDocument(c, {
    // 今までのサイト（open）の HTML は変えない。新しいサイトのときだけ、登録が開いているかを伝える
    page: { kind: 'login', methods: { google: isGoogleAvailable(c.env, c.req.url), passkey: isPasskeyAvailable(c.env, c.req.url) }, ...(isSoon(c.env) ? { signupOpen: !signupClosed(c.env) } : {}) },
    head: { title: copyOf(c).login.pageTitle },
  });
}

/** handle を選ぶ画面。中身はブラウザが読む（GET /auth/signup/pending）。パスキーを作るのは、できた後に回復のコードを見せるので、作ったページの中で進める。 */
export async function renderSignupPage(c: PageContext): Promise<Response> {
  if (await getSessionUser(c)) return c.redirect(localizedPath(localeOfPath(c.req.path), '/'));
  return renderDocument(c, { page: { kind: 'signup', methods: { passkey: isPasskeyAvailable(c.env, c.req.url) } }, head: { title: copyOf(c).signup.pageTitle } });
}

/** 今までの /saved のリンクを壊さない（docs/tasks/T020.md「2」）。ログインの確かめは行った先でする。 */
export function redirectSaved(c: PageContext): Response {
  return c.redirect(`${localizedPath(localeOfPath(c.req.path), '/account/saved')}${new URL(c.req.url).search}`, 301);
}

/** アカウントのページ。中身はブラウザが API で読む（GET /api/account など）。HTML は枠だけで、人によって変えない。 */
export async function renderAccountPage(c: PageContext): Promise<Response> {
  const user = await getSessionUser(c);
  if (!user) return c.redirect(`${localizedPath(localeOfPath(c.req.path), '/login')}?next=${encodeURIComponent(c.req.path)}`);
  // 作り直しのあいだ（soon）、運営には新しいサイトの骨組み（上に「作る」「商品」）で出す。このページはキャッシュしないので、人で変えてよい
  return renderDocument(c, { inside: user.isOperator === true, head: { title: copyOf(c).account.pageTitle } });
}

/** 作品を置く画面（docs/tasks/T021.md 段階 B）。ログインが要る。中身はブラウザが作る。HTML は人によって変えず、キャッシュしない。 */
export async function renderNewWorkPage(c: PageContext): Promise<Response> {
  const user = await getSessionUser(c);
  // 全員に開くまでは、運営のほかには道があることも見せない
  if (c.env.POSTING_OPEN !== '1' && !canPost(c.env, user)) return renderNotFound(c);
  if (!user) return c.redirect(`${localizedPath(localeOfPath(c.req.path), '/login')}?next=${encodeURIComponent(c.req.path + new URL(c.req.url).search)}`);
  return renderDocument(c, { head: { title: copyOf(c).post.pageTitle }, frameGuard: true });
}

/** 審査の画面（docs/tasks/T021.md 段階 C）。運営だけ。ほかの人には、ないページと同じ 404。 */
export async function renderReviewPage(c: PageContext): Promise<Response> {
  const user = await getSessionUser(c);
  if (!user?.isOperator) return renderNotFound(c);
  return renderDocument(c, { head: { title: copyOf(c).review.pageTitle }, frameGuard: true });
}

/** 欲しい物の一覧（SOON001）。運営だけ。ほかの人には、ないページと同じ 404。中身はブラウザが API で読む。 */
export async function renderWantsPage(c: PageContext): Promise<Response> {
  const user = await getSessionUser(c);
  if (!user?.isOperator) return renderNotFound(c);
  return renderDocument(c, { inside: true, head: { title: copyOf(c).wants.pageTitle } });
}

// ---- 新しいサイトの中（SOON001）。"open" では、どれもないページ。"soon" では、道の手前（app.ts）で運営だけに絞ってある

/** 入口とハブに見せる商品の数。 */
const SHELF_PREVIEW = 3;

/** 入口（LP）の中身。棚の先頭の商品を少しだけ見せる（運営が棚に並べたものだけ。なければ出さない）。 */
export const landingPage = async (c: PageContext) => ({ kind: 'landing' as const, products: (await listProducts(c.env.DB, localeOfPath(c.req.path))).slice(0, SHELF_PREVIEW) });

/**
 * ハブ（DESIGN002）。ログインした人の場所。ログインしていなければ、ログインの画面へ送る（終わったら戻る）。
 * HTML は人によって変えない（名前、自分が頼んだ物は、載った後に /api/me と /api/account/wants で読む）。棚の先頭だけ HTML に入れる。
 * キャッシュの一覧（cachePolicy.ts）に入れないので、private, no-store になる。
 */
export async function renderHubPage(c: PageContext): Promise<Response> {
  if (!isSoon(c.env)) return renderNotFound(c);
  const locale = localeOfPath(c.req.path);
  // 人で答えが変わる（ログインした人には画面、していない人にはログインへの道）。共有のキャッシュに置かない
  if (!(await getSessionUser(c))) return toLogin(c, '/home');
  const products = (await listProducts(c.env.DB, locale)).slice(0, SHELF_PREVIEW);
  return renderDocument(c, { inside: true, page: { kind: 'hub', products }, head: { title: copyOf(c).site.hub.pageTitle } });
}

/** 設計の絵（public/site）の絶対 URL。共有の絵（og:image）に使う。 */
const siteImageUrl = (c: PageContext, name: string) => `${shareOrigin(c.req.url)}/site/${name}-1200.webp`;

/** 本人だけの画面へ来た、ログインしていない人を、ログインの画面へ送る（終わったら、その画面へ戻る）。人で答えが変わるので、置かせない。 */
function toLogin(c: PageContext, path: string): Response {
  const locale = localeOfPath(c.req.path);
  c.header('Cache-Control', 'private, no-store');
  return c.redirect(`${localizedPath(locale, '/login')}?next=${encodeURIComponent(localizedPath(locale, path))}`, 302);
}

/**
 * 頼んだ物の一覧（DESIGN003）。本人だけの画面。HTML には、だれの物も入れない（載った後に /api/account/wants で読む）。
 * キャッシュの一覧（cachePolicy.ts）に入れないので、private, no-store になる。
 */
export async function renderRequestsPage(c: PageContext): Promise<Response> {
  if (!isSoon(c.env)) return renderNotFound(c);
  if (!(await getSessionUser(c))) return toLogin(c, '/requests');
  return renderDocument(c, { inside: true, page: { kind: 'requests' }, head: { title: copyOf(c).site.requests.pageTitle } });
}

/**
 * 頼んだ物の1件（DESIGN003）。本人だけの画面。HTML と題には、頼んだ物の中身を入れない（番号は道にあるだけ）。
 * 中身は、載った後に /api/account/wants/:id で読む。自分の物でなければ、画面が「見つかりません」を出す（ほかの人の物があるかは、分からない）。
 */
export async function renderRequestPage(c: PageContext): Promise<Response> {
  if (!isSoon(c.env)) return renderNotFound(c);
  const id = c.req.param('id') ?? '';
  if (!(await getSessionUser(c))) return toLogin(c, `/requests/${id}`);
  return renderDocument(c, { inside: true, page: { kind: 'request' }, head: { title: copyOf(c).site.requests.itemTitle } });
}

/** 作られた物の一覧（DESIGN003）。設計の絵の場所。中身は、コードの中の一覧（src/made.ts）。 */
export async function renderMadePage(c: PageContext): Promise<Response> {
  if (!isSoon(c.env)) return renderNotFound(c);
  const text = copyOf(c).site.made;
  return renderDocument(c, { inside: true, page: { kind: 'made' }, head: { title: text.pageTitle, description: text.description, image: siteImageUrl(c, MADE[0].cover), path: '/made' } });
}

/** 作られた物の1件。一覧にない名前は、ないページ。共有の題と絵を HTML に入れる。 */
export async function renderMadeItemPage(c: PageContext): Promise<Response> {
  if (!isSoon(c.env)) return renderNotFound(c);
  const item = madeOf(c.req.param('slug') ?? '');
  if (!item) return renderDocument(c, { inside: true, page: { kind: 'not-found' }, head: { title: copyOf(c).notFound.pageTitle }, status: 404 });
  const text = copyOf(c).site.made;
  return renderDocument(c, {
    inside: true,
    page: { kind: 'made-item', slug: item.slug },
    head: { title: text.itemTitle(text.items[item.slug].name), description: text.items[item.slug].about, image: siteImageUrl(c, item.cover), path: `/made/${item.slug}` },
  });
}

/** 入口（LP）を、ログインしている人にも見せる道（DESIGN002）。/ は、ログインしている人をハブへ送るため。検索には / を伝える。 */
export async function renderWelcomePage(c: PageContext): Promise<Response> {
  if (!isSoon(c.env)) return renderNotFound(c);
  const { site } = copyFor(localeOfPath(c.req.path));
  return renderDocument(c, { inside: true, page: await landingPage(c), head: { title: site.landing.pageTitle, description: site.landing.description, path: '/' } });
}

/** 作る場所。欲しい物を言う所。中身はブラウザが作る。 */
export async function renderMakePage(c: PageContext): Promise<Response> {
  if (!isSoon(c.env)) return renderNotFound(c);
  return renderDocument(c, { inside: true, head: { title: copyOf(c).site.make.pageTitle, description: copyOf(c).site.make.description } });
}

/** 商品の棚。並んでいる商品を HTML に入れる。 */
export async function renderProductsPage(c: PageContext): Promise<Response> {
  if (!isSoon(c.env)) return renderNotFound(c);
  const products = await listProducts(c.env.DB, localeOfPath(c.req.path));
  return renderDocument(c, { inside: true, page: { kind: 'products', products }, head: { title: copyOf(c).site.products.pageTitle, description: copyOf(c).site.products.description } });
}

/** 商品の1つ。棚に並んでいなければ、ないページ。 */
export async function renderProductPage(c: PageContext): Promise<Response> {
  if (!isSoon(c.env)) return renderNotFound(c);
  const product = await getProduct(c.env.DB, c.req.param('id') ?? '', localeOfPath(c.req.path));
  // ここへ来るのは中に入れる人だけ（worker/app.ts の門）。ない商品も、中の形のないページで返す
  if (!product) return renderDocument(c, { inside: true, page: { kind: 'not-found' }, head: { title: copyOf(c).notFound.pageTitle }, status: 404 });
  return renderDocument(c, { inside: true, page: { kind: 'product', product }, head: { title: copyOf(c).site.products.productTitle(product.name), description: product.tagline ?? undefined } });
}

/** 運営の画面の入口。運営だけ。ほかの人には、ないページと同じ 404。 */
export async function renderOpsPage(c: PageContext): Promise<Response> {
  const mode = siteModeOf(c.env);
  if (mode === 'open' || !(await getSessionUser(c))?.isOperator) return renderNotFound(c);
  // 入口に、たまっている数を出す（欲しい物、棚の商品、下書き）
  const [wants, products] = await c.env.DB.batch<{ n: number; listed: number | null }>([
    c.env.DB.prepare('SELECT COUNT(*) AS n, NULL AS listed FROM wants'),
    c.env.DB.prepare(`SELECT COUNT(*) AS n, SUM(status = 'listed') AS listed FROM products`),
  ]);
  const listed = products.results[0]?.listed ?? 0;
  const counts = { wants: wants.results[0]?.n ?? 0, listed, drafts: (products.results[0]?.n ?? 0) - listed };
  return renderDocument(c, { inside: true, page: { kind: 'ops', mode, counts }, head: { title: copyOf(c).site.ops.pageTitle } });
}

/** 商品の出し入れ。運営だけ。中身はブラウザが API で読む。 */
export async function renderProductsAdminPage(c: PageContext): Promise<Response> {
  if (!isSoon(c.env) || !(await getSessionUser(c))?.isOperator) return renderNotFound(c);
  return renderDocument(c, { inside: true, head: { title: copyOf(c).site.ops.productsTitle } });
}

/** サイトを表す1枚（apps/web/public/og-home.png。scripts/make-site-images.mjs が作る）。 */
export const siteImage = (c: PageContext) => `${shareOrigin(c.req.url)}/og-home.png`;

/** プライバシー（docs/tasks/T016.md「1」）。中身は React の木にあり、人によって変わらない。 */
export const renderPrivacyPage = (c: PageContext) =>
  renderDocument(c, {
    head: { title: copyOf(c).privacy.pageTitle, description: copyOf(c).privacy.description, image: siteImage(c), path: '/privacy' },
  });

/** 運営者（docs/tasks/T016.md「1」）。 */
export const renderAboutPage = (c: PageContext) =>
  renderDocument(c, {
    head: { title: copyOf(c).about.pageTitle, description: copyOf(c).about.description, image: siteImage(c), path: '/about' },
  });

/** 利用規約（docs/tasks/T027.md）。 */
export const renderTermsPage = (c: PageContext) =>
  renderDocument(c, {
    head: { title: copyOf(c).terms.pageTitle, description: copyOf(c).terms.description, image: siteImage(c), path: '/terms' },
  });

export async function renderCreatorPage(c: PageContext): Promise<Response> {
  const db = c.env.DB;
  const handle = c.req.param('handle') ?? '';
  const creator = await getCreator(db, handle);
  if (!creator) {
    // 前の handle なら、新しい方へ転送する（docs/tasks/T020.md「1」）
    const moved = await findMovedCreator(db, handle);
    if (moved) return c.redirect(`${localizedPath(localeOfPath(c.req.path), `/c/${encodeURIComponent(moved)}`)}${new URL(c.req.url).search}`, 301);
  }
  const works = creator ? await listCreatorWorks(db, creator.id) : [];
  // 承認済みの作品がない作者のページは出さない（下書きしかない人の名前を見せない）
  if (!creator || works.length === 0) return renderNotFound(c);

  return renderDocument(c, {
    page: { kind: 'creator', creator: creator.profile, totals: await getCreatorTotals(db, creator.id), works },
    head: {
      title: copyOf(c).creator.pageTitle(creator.profile.name, creator.profile.handle),
      image: ogImage(c, works[0]),
      path: `/c/${encodeURIComponent(creator.profile.handle)}`,
    },
  });
}
