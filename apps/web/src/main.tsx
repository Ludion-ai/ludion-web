import { StrictMode, type ComponentType } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from './App';
import type { Copy } from './copy';
import type { PageData } from './data/pages';
import { LocaleProvider } from './hooks/useCopy';
import { localeOfPath, routerBasename, type Locale } from './i18n';
import { startAnalytics } from './lib/analytics';
import { CODE_ATTRIBUTE } from './lib/codeText';
import type { Work } from './data/works';
import { PageDataProvider } from './hooks/usePageData';
import { SiteModeProvider, siteModeOfDocument, type SiteMode } from './hooks/useSiteMode';
import { WorksProvider } from './hooks/useWorks';

declare global {
  interface Window {
    /** index.html のインラインのスクリプトが、別の言語へ移るときに立てる */
    __ldLeaving?: boolean;
  }
}

const locale = localeOfPath(window.location.pathname);
const site = siteModeOfDocument();

/**
 * 今のページの形の道と、今の言語の文字だけを読む（LIGHT001）。ほかの形の画面と、ほかの言語の文字は読まない。
 * Worker が HTML の頭の台本で、同じファイルを先に読み始めさせている（worker/ssr.ts の laterLoads）ので、ここで待つ段は増えない。React は前と同じく load より前に載り始める。
 */
const SITE_LOADERS: Record<SiteMode, () => Promise<ComponentType>> = {
  open: () => import('./sites/OpenSite').then((module) => module.OpenSite),
  soon: () => import('./sites/SoonSite').then((module) => module.SoonSite),
  inside: () => import('./sites/InsideSite').then((module) => module.InsideSite),
};
const COPY_LOADERS: Record<Locale, () => Promise<Copy>> = {
  ja: () => import('./copy').then((module) => module.copy),
  en: () => import('./copy.en').then((module) => module.copyEn),
};

const container = document.getElementById('root')!;

/** Worker が HTML に埋め込んだ JSON（worker/ssr.ts）。ホームには一覧、作品と作り手のページにはページのデータがある。 */
function embedded<T>(id: string): T | null {
  const text = document.getElementById(id)?.textContent;
  return text ? (JSON.parse(text) as T) : null;
}

/**
 * 作品のページの「コピーされるコード」は JSON に入っていない（worker/ssr.ts。PERF002「2」）。
 * Worker が描いたコードの箱の文字から戻す。載せる前に戻すので、React は同じ文字で載り、コピーも押した操作の中でそのまま書ける
 */
function withSnippet(page: PageData | null): PageData | null {
  if (page?.kind !== 'work' || typeof page.snippet === 'string') return page;
  return { ...page, snippet: document.querySelector(`[${CODE_ATTRIBUTE}]`)?.textContent ?? '' };
}

const pageData = withSnippet(embedded<PageData>('ld-page'));

const appOf = (Site: ComponentType, words: Copy) => (
  <StrictMode>
    <BrowserRouter basename={routerBasename(locale)}>
      <LocaleProvider locale={locale} copy={words}>
        <SiteModeProvider value={site}>
          <WorksProvider initial={embedded<Work[]>('ld-works')}>
            <PageDataProvider value={pageData}>
              <App sites={{ [site]: Site }} />
            </PageDataProvider>
          </WorksProvider>
        </SiteModeProvider>
      </LocaleProvider>
    </BrowserRouter>
  </StrictMode>
);

// Worker が描いた HTML の上に載せる。#root が空のページ（作っていないページ）は、ここで描く。
// 別の言語へ移るところなら動かさない。閲覧数を二重に数えず、GA4 にも送らない
if (!window.__ldLeaving) {
  // 自分だけの作品のページでは GA4 を動かさない。ページの URL に作品の ID が入るため（docs/tasks/T036.md「2」）
  if (!(pageData?.kind === 'work' && pageData.private)) startAnalytics();
  void Promise.all([SITE_LOADERS[site](), COPY_LOADERS[locale]()]).then(([Site, words]) => {
    const app = appOf(Site, words);
    if (container.firstElementChild) hydrateRoot(container, app);
    else createRoot(container).render(app);
  }, (error: unknown) => {
    // 読めなかったとき（回線が切れた、など）は、Worker が描いたページのまま残す（入口の JS が読めなかったときと同じ）
    console.error('ページの JS を読めなかった', error);
  });
}
