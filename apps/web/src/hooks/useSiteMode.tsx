import { createContext, useContext } from 'react';

/** サイトの形（worker/siteMode.ts。SOON001）。open は今までの形、soon は準備中。 */
export type SiteMode = 'open' | 'soon';

const SiteModeContext = createContext<SiteMode>('open');

export const SiteModeProvider = SiteModeContext.Provider;

/** Worker が <html data-site="soon"> を付けたページか（worker/ssr.ts）。Worker の描画とブラウザで同じ値になる。 */
export const siteModeOfDocument = (): SiteMode => (document.documentElement.dataset.site === 'soon' ? 'soon' : 'open');

/** 準備中か。 */
export const useSoon = (): boolean => useContext(SiteModeContext) === 'soon';
