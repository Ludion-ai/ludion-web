import { createContext, useContext } from 'react';

/**
 * サイトの形（worker/siteMode.ts、worker/ssr.ts。SOON001）。
 * - open：今までの形（UI の作品の場）
 * - soon：準備中のページ（作り直しのあいだ、運営でない人に出す）
 * - inside：新しいサイトの中（LP、作る、商品）
 */
export type SiteMode = 'open' | 'soon' | 'inside';

const SiteModeContext = createContext<SiteMode>('open');

export const SiteModeProvider = SiteModeContext.Provider;

/** Worker が <html data-site="…"> に付けた形（worker/ssr.ts）。Worker の描画とブラウザで同じ値になる。 */
export function siteModeOfDocument(): SiteMode {
  const site = document.documentElement.dataset.site;
  return site === 'soon' || site === 'inside' ? site : 'open';
}

export const useSiteMode = (): SiteMode => useContext(SiteModeContext);

/** 今までの形ではないか（準備中か、新しいサイトの中）。作品の一覧への道、AI の鍵の新しい発行、新しい登録の入口を出さない。 */
export const useSoon = (): boolean => useContext(SiteModeContext) !== 'open';

/** 新しいサイトの中か。 */
export const useInside = (): boolean => useContext(SiteModeContext) === 'inside';
