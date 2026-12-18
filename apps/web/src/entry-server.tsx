import { StrictMode } from 'react';
import { renderToReadableStream } from 'react-dom/server';
import { StaticRouter } from 'react-router';
import { errorType, logError } from '../worker/log';
import { LocaleProvider } from './hooks/useCopy';
import { localeOfPath, routerBasename } from './i18n';
import { App, type Sites } from './App';
import { copyFor } from './copies';
import type { PageData } from './data/pages';
import type { Work } from './data/works';
import { PageDataProvider } from './hooks/usePageData';
import { SiteModeProvider, type SiteMode } from './hooks/useSiteMode';
import { WorksProvider } from './hooks/useWorks';
import { InsideSite } from './sites/InsideSite';
import { OpenSite } from './sites/OpenSite';
import { SoonSite } from './sites/SoonSite';

/** Worker は、どの形の道も持つ（ブラウザは今の形の分だけを読む。main.tsx） */
const SITES: Sites = { open: OpenSite, soon: SoonSite, inside: InsideSite };

type RenderOptions = { location: string; works: Work[] | null; page: PageData | null; site?: SiteMode };

/** Worker が HTML を作る（worker/ssr.ts）。main.tsx と同じ木にする。 */
export function renderApp({ location, works, page, site = 'open' }: RenderOptions): Promise<ReadableStream<Uint8Array>> {
  const locale = localeOfPath(new URL(location, 'https://ludion.ai').pathname);
  return renderToReadableStream(
    <StrictMode>
      <StaticRouter location={location} basename={routerBasename(locale)}>
        <LocaleProvider locale={locale} copy={copyFor(locale)}>
          <SiteModeProvider value={site}>
            <WorksProvider initial={works}>
              <PageDataProvider value={page}>
                <App sites={SITES} />
              </PageDataProvider>
            </WorksProvider>
          </SiteModeProvider>
        </LocaleProvider>
      </StaticRouter>
    </StrictMode>,
    { onError: (error) => logError('ssr_failed', { type: errorType(error) }) },
  );
}
