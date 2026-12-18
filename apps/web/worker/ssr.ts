// HTML を Worker で作る（SPEC.md「0」「10」）。
// Vite が作った index.html（JS と CSS の URL が入っている）の #root に、React の描画を流し込む。
// ページのデータは HTML の中の JSON に入れ、ブラウザで取り直さない。人によって HTML を変えない。

import type { Context } from 'hono';
import beforeApp from 'virtual:ludion/before-app';
import { renderApp } from 'virtual:ludion/entry-server';
import frameGuard from 'virtual:ludion/frame-guard';
import previewStart from 'virtual:ludion/preview-start';
import type { PageData } from '../src/data/pages';
import { localeOfPath, localizedPath } from '../src/i18n';
import { survivesHtmlText } from '../src/lib/codeText';
import type { Work } from '../src/data/works';
import { SIGNED_KEY } from '../src/lib/signedKey';
import { canonicalUrl } from './cachePolicy';
import type { Env } from './env';
import { siteModeOf } from './siteMode';

const ROOT = '<div id="root"></div>';
const ROOT_OPEN = '<div id="root">';
const TITLE = /<title>[^<]*<\/title>/;
/** ブラウザが後から読むファイルの一覧（vite.config.ts の preloadLater）。印は、サイトの形（site:…）と言語（copy:…） */
const LATER_PRELOAD = /<link rel="modulepreload"[^>]*? href="([^"]+)" data-ld-load="([^"]*)">/g;
const ENTRY_SCRIPT = '<script type="module"';

/**
 * 後から読むファイルのうち、今のページの形と言語の物だけを、先に読み始めさせる（LIGHT001）。ほかの形と言語のファイルは読ませない。
 * <link rel="modulepreload"> のままだと、最初の絵に要る CSS と回線を取り合って、最初の絵が遅れた（LIGHT001 で測った）。
 * そこで、CSS が届いた後に動く台本（type="module" は、文書を読み終えて CSS が届くまで待つ）で、読み始める。
 * 入口の JS より前に置く（module の台本は書いた順に動くので、後ろに置くと、入口の JS が届くまで待ってしまう）。
 * 先読みの <link> ではなく、<script type="module"> として足す。ブラウザは、足した台本が動き終わるまで load を待つ。
 * 足したファイルは、動いたその場で中身を入口の JS へ渡し、そろったその場で React が載り始める（src/lib/arrival.ts）。
 * だから前と同じく、React は load より前に載り始める（load の直後に押したり書いたりしても届く）。
 */
export function laterLoads(head: string, site: 'open' | 'soon' | 'inside', locale: 'ja' | 'en'): string {
  const files: string[] = [];
  const rest = head.replace(LATER_PRELOAD, (_tag, href: string, marks: string) => {
    const list = marks.split(' ');
    if (list.includes(`site:${site}`) || list.includes(`copy:${locale}`)) files.push(href);
    return '';
  });
  const at = rest.indexOf(ENTRY_SCRIPT);
  if (!files.length || at < 0) return rest;
  const script = `<script type="module">for(const h of ${JSON.stringify(files)}){const s=document.createElement("script");s.type="module";s.crossOrigin="";s.src=h;document.head.append(s)}</script>`;
  return rest.slice(0, at) + script + rest.slice(at);
}

const encoder = new TextEncoder();

/** <script> の中に安全に置ける JSON。作品の題名は作り手が書くので、</script> で抜けられないようにする。 */
function embedJson(value: unknown): string {
  return JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

/**
 * HTML に埋め込むページのデータ。作品のページの「コピーされるコード」は、コードの箱（<pre>）に同じ文字があるので入れない。
 * ブラウザが箱の文字から戻す（src/main.tsx。PERF002「2」）。HTML の文字で戻らないコード（CR、NUL など）だけは入れる
 */
function pageJson(page: PageData): unknown {
  if (page.kind !== 'work' || !survivesHtmlText(page.snippet)) return page;
  const { snippet: _inPre, ...rest } = page;
  return rest;
}

/** 前の文字列、React の流れ、後ろの文字列を、1本の流れにする。 */
function surround(before: string, body: ReadableStream<Uint8Array>, after: string): ReadableStream<Uint8Array> {
  const reader = body.getReader();
  let stage: 'before' | 'body' | 'done' = 'before';
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (stage === 'before') {
        stage = 'body';
        controller.enqueue(encoder.encode(before));
        return;
      }
      if (stage === 'done') return;
      const { done, value } = await reader.read();
      if (done) {
        stage = 'done';
        controller.enqueue(encoder.encode(after));
        controller.close();
      } else {
        controller.enqueue(value);
      }
    },
    cancel(reason) {
      return reader.cancel(reason);
    },
  });
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** 共有され、検索に出るページの <title>、説明、OG、canonical（CLAUDE.md「技術の決定」、docs/tasks/T016.md「2.6」）。 */
export interface PageHead {
  title: string;
  /** meta の説明と og:description。なければ付けない */
  description?: string;
  /** og:image の絶対 URL。なければ付けない */
  image?: string;
  /** 言語のない道（/p/x）。rel=canonical と、言語の対応（hreflang）をここから作る */
  path?: string;
  /** JSON-LD（構造化データ） */
  jsonLd?: unknown;
}

function headTags({ title, description, image, path, jsonLd }: PageHead, locale: 'ja' | 'en'): string {
  const text = escapeHtml(title);
  const tags = [`<title>${text}</title>`, `<meta property="og:title" content="${text}">`];
  if (description) {
    const about = escapeHtml(description);
    tags.push(`<meta name="description" content="${about}">`, `<meta property="og:description" content="${about}">`);
  }
  if (image) tags.push(`<meta property="og:image" content="${escapeHtml(image)}">`);
  tags.push('<meta name="twitter:card" content="summary_large_image">');
  tags.push(`<meta property="og:locale" content="${locale === 'ja' ? 'ja_JP' : 'en_US'}">`);
  if (path) {
    const ja = escapeHtml(canonicalUrl(path));
    const en = escapeHtml(canonicalUrl(localizedPath('en', path)));
    tags.push(
      `<link rel="canonical" href="${locale === 'ja' ? ja : en}">`,
      `<link rel="alternate" hreflang="ja" href="${ja}">`,
      `<link rel="alternate" hreflang="en" href="${en}">`,
      `<link rel="alternate" hreflang="x-default" href="${en}">`,
    );
  }
  if (jsonLd) tags.push(`<script type="application/ld+json">${embedJson(jsonLd)}</script>`);
  return tags.join('');
}

/**
 * 新しいサイトの中の head に足す物（DESIGN003）。
 * - ページを移るときに、上の帯とドックを動かさず、今いる所のレンズを滑らせる（View Transitions。効かないブラウザでは何も起きない）。動きを減らす設定では頼まない。
 * - ログインしていた端末では、最初に描く前に、ログインした人の印を付ける。読むのは、この端末の1つの値だけ。
 *   ログインしていない人にだけ出す画面（入口の /。data-anon）では、付けない。
 */
const INSIDE_HEAD = `<style>@media (prefers-reduced-motion: no-preference){@view-transition{navigation:auto}}</style><script>try{if(!document.documentElement.hasAttribute("data-anon")&&localStorage.getItem(${JSON.stringify(SIGNED_KEY)})==="1")document.documentElement.setAttribute("data-signed","1")}catch(e){}</script>`;

export interface DocumentOptions {
  /** ホームの一覧。ほかのページでは null */
  works?: Work[] | null;
  /** 作品のページと作り手のページのデータ。ホームでは null */
  page?: PageData | null;
  head?: PageHead;
  status?: 200 | 404;
  /** 作品の枠があるページ（作品のページのほか、投稿と審査の画面）。今はヘッダーのスイッチがどのページにもあるので、見張りはどのページにも入る */
  frameGuard?: boolean;
  /**
   * 新しいサイトの中の画面として描く（SOON001）。"soon" のとき、道が運営だと確かめた後にだけ立てる（worker/siteView.ts）。
   * 立てた応答は人によって変わるので、道の側でキャッシュさせない。"live" では、立てなくてもどの画面も中の形になる
   */
  inside?: boolean;
  /** ログインしていない人にだけ出す画面（入口の /。DESIGN003）。ログインした人の帯を、端末の控えでは出さない */
  anon?: boolean;
}

export async function renderDocument(c: Context<{ Bindings: Env }>, options: DocumentOptions): Promise<Response> {
  const { works = null, page = null, status = 200 } = options;
  // 今までの形でないとき（SOON001）は、共有の画像を付けない（サイトの1枚は UI の作品の一覧の絵）
  const mode = siteModeOf(c.env);
  const site = mode === 'open' ? 'open' : mode === 'live' || options.inside ? 'inside' : 'soon';
  // 設計の絵（/site/…。作られた物のページ。DESIGN003）だけは、そのまま付ける
  const keepImage = options.head?.image?.includes('/site/') === true;
  const pageHead = site !== 'open' && options.head && !keepImage ? { ...options.head, image: undefined } : options.head;
  const url = new URL(c.req.url);
  // index.html はビルドの結果（開発では Vite が変換したもの）
  const templateResponse = await c.env.ASSETS.fetch(new Request(new URL('/', url)));
  const template = await templateResponse.text();
  const [head, tail] = template.split(ROOT);
  if (tail === undefined) throw new Error(`index.html に ${ROOT} がない（${templateResponse.status}）`);
  const locale = localeOfPath(url.pathname);
  const preloaded = laterLoads(head, site, locale);
  const withHead = pageHead ? preloaded.replace(TITLE, () => headTags(pageHead, locale)) : preloaded;
  const localized = locale === 'en' ? withHead.replace('<html lang="ja">', '<html lang="en">') : withHead;
  // サイトの形の印（soon は準備中、inside は新しいサイトの中）。ブラウザの React が、Worker と同じ形で載るために読む（src/hooks/useSiteMode.tsx）。
  // 開いた形の HTML は1文字も変えない
  // 新しいサイトの中では、ログインした人の印（data-signed。DESIGN003）も付ける。本人だけの画面は HTML から、ほかの画面は、端末の控えを読む小さな台本で（src/lib/signedHint.ts）。
  // 台本は head に置き、最初に描く前に動かす（ログインした人の帯が、後から出てこないように）。ページを移るときの見せ方（効くブラウザだけ。動きを減らす設定では切る）も、ここで頼む
  const own = page?.kind === 'hub' || page?.kind === 'requests' || page?.kind === 'request';
  const marked = site === 'open' ? localized : localized.replace('<html lang="', `<html data-site="${site}"${site === 'inside' && own ? ' data-signed="1"' : ''}${site === 'inside' && options.anon ? ' data-anon' : ''} lang="`);
  const documentHead = site === 'inside' ? marked.replace('<head>', () => `<head>${INSIDE_HEAD}`) : marked;

  const app = await renderApp({ location: url.pathname + url.search, works, page, site });
  const data = [
    works ? `<script type="application/json" id="ld-works">${embedJson(works)}</script>` : '',
    page ? `<script type="application/json" id="ld-page">${embedJson(pageJson(page))}</script>` : '',
  ].join('');
  // ヘッダーのスイッチ（docs/tasks/T035.md「3」）がどのページにも作品の枠を置くので、どのページにも入れる。枠より先に動くよう、#root の前に置く
  // 作品のページは、枠を読み始める関数も先に置く。呼ぶのは枠の入れ物の直後の台本（WorkPage.tsx。PERF002「1」）
  const guard = `<script>${frameGuard}</script>${page?.kind === 'work' ? `<script>${previewStart}</script>` : ''}`;
  const html = surround(`${documentHead}${guard}${ROOT_OPEN}`, app, `</div>${data}<script>${beforeApp}</script>${tail}`);
  return new Response(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}
