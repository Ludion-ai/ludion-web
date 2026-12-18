import type { ComponentType } from 'react';
import { useSiteMode, type SiteMode } from './hooks/useSiteMode';

/**
 * サイトの形ごとの道（sites/。SOON001）。Worker は3つとも持つ（entry-server.tsx）。
 * ブラウザは、今のページの形の分だけを読んで渡す（main.tsx。LIGHT001）。ほかの形の画面の JS を読まないため。
 */
export type Sites = Partial<Record<SiteMode, ComponentType>>;

export function App({ sites }: { sites: Sites }) {
  const site = useSiteMode();
  const Site = sites[site];
  if (!Site) throw new Error(`サイトの形 ${site} の道を読んでいない`);
  return <Site />;
}
