import type { ComponentType } from 'react';
import type { Copy } from '../copy';
import type { SiteMode } from '../hooks/useSiteMode';
import type { Locale } from '../i18n';

/**
 * 入口の JS（main.tsx）と、後から読むファイル（src/arrive/）が出会う所（LIGHT001）。
 * 後から読むファイルは、ブラウザで動いたその場で、中身をここへ渡す。入口の JS が待っていれば、そろったその場で React を載せる。
 * Worker は、後から読むファイルを <script type="module"> として足す（worker/ssr.ts の laterLoads）。ブラウザは、足した台本が動き終わるまで load を待つ。
 * だから React は、前と同じく load より前に載り始める（load の直後に押したり書いたりしても届く）。
 * import() の約束が解けるのを待つ形では、遅いスマホの形で、React が load の後になった（LIGHT001 で測った）。
 */
type Start = (Site: ComponentType, words: Copy) => void;

const sites: Partial<Record<SiteMode, ComponentType>> = {};
const words: Partial<Record<Locale, Copy>> = {};
let waiting: { site: SiteMode; locale: Locale; start: Start } | null = null;

function startIfReady() {
  if (!waiting) return;
  const Site = sites[waiting.site];
  const found = words[waiting.locale];
  if (!Site || !found) return;
  const { start } = waiting;
  waiting = null;
  start(Site, found);
}

export function siteArrived(site: SiteMode, Site: ComponentType) {
  sites[site] = Site;
  startIfReady();
}

export function wordsArrived(locale: Locale, found: Copy) {
  words[locale] = found;
  startIfReady();
}

/** 今のページの形と言語の分がそろったら（もうそろっていれば、すぐに）start を呼ぶ。 */
export function startWhenArrived(site: SiteMode, locale: Locale, start: Start) {
  waiting = { site, locale, start };
  startIfReady();
}
