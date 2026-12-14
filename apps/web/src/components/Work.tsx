import { type KeyboardEvent, type ReactNode, useRef } from 'react';

// 中に入った後のページの形（DESIGN004。SPEC「20」の「作業の形」）。入口（LP）の「段ごとに1つ」とは別の形。
// 大きな題の帯を置かず、最初の画面から中身を出す。うすい地の上に、白い板を重ねる。ページの中に、2段目の行き先（切り替え）を持つ。

/** ページの幅と、上の余白（上の帯のすぐ下から始める）。 */
export const WORK = 'mx-auto w-full max-w-[1120px] pt-4 text-site-fg md:pt-8';
/** ページの題。入口の題（104px まで）より、ずっと小さい。 */
export const WORK_TITLE = 'text-hero-sm font-bold md:text-display-sm';
/** 白い板。うすい地（site-field）の上に重ねる。 */
export const PANEL = 'rounded-picture bg-site-bg shadow-card';
export const PANEL_TITLE = 'text-subhead font-bold text-site-fg';
/** PC でだけ白い板になる箱（モバイルでは、地の上にそのまま置く）。 */
export const PANEL_PC = 'lg:rounded-picture lg:bg-site-bg lg:shadow-card';
/** モバイルでは、画面の幅いっぱいの白い面（アプリの一覧の形）。PC では、白い板。 */
export const SHEET = '-mx-6 bg-site-bg px-6 md:-mx-10 md:px-10 lg:mx-0 lg:rounded-picture lg:shadow-card';
/** モバイルで、横に送る並び（画面の端まで流れる）。PC では、ふつうの縦の並び。 */
export const SWIPE = '-mx-6 flex snap-x scroll-px-6 gap-3 overflow-x-auto px-6 pb-2 md:-mx-10 md:scroll-px-10 md:px-10 lg:mx-0 lg:block lg:px-0 lg:pb-0';

/**
 * ページの中の切り替え（2段目の行き先）。左右の矢印でも移れる。
 * 選んだ物の中身は、id が `${id}-panel` の箱に出す（呼ぶ側が role="tabpanel" と aria-labelledby を付ける）。
 * fill：モバイルでは、幅いっぱいに等しく分ける（アプリの切り替えの形）。PC では、中身の幅。
 */
export function Tabs<T extends string>({ id, label, tabs, value, onChange, fill = false, className = '' }: { id: string; label: string; tabs: readonly { key: T; label: ReactNode }[]; value: T; onChange: (key: T) => void; fill?: boolean; className?: string }) {
  const list = useRef<HTMLDivElement>(null);
  const onKey = (event: KeyboardEvent) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = tabs[(tabs.findIndex((tab) => tab.key === value) + step + tabs.length) % tabs.length];
    onChange(next.key);
    list.current?.querySelector<HTMLElement>(`#${CSS.escape(`${id}-tab-${next.key}`)}`)?.focus();
  };
  return (
    <div ref={list} role="tablist" aria-label={label} onKeyDown={onKey} className={`max-w-full gap-1 overflow-x-auto rounded-chip bg-site-key p-1 ${fill ? 'flex lg:inline-flex' : 'inline-flex'} ${className}`}>
      {tabs.map((tab) => {
        const selected = tab.key === value;
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            id={`${id}-tab-${tab.key}`}
            aria-selected={selected}
            aria-controls={`${id}-panel`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.key)}
            className={`press inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-chip px-5 text-body font-semibold ${fill ? 'max-lg:flex-1' : ''} ${selected ? 'bg-site-bg text-site-fg shadow-card' : 'text-site-fg-3 hover:text-site-fg'}`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
