import { createContext, useContext, type ReactNode } from 'react';
import type { Copy } from '../copy';
import type { Locale } from '../i18n';

const LocaleContext = createContext<Locale>('ja');
const CopyContext = createContext<Copy | null>(null);

/**
 * 今の言語と、その言語の画面の文字。Worker は両方の言語を持ち（copies.ts）、ブラウザは今の言語の分だけを読んで渡す（main.tsx。LIGHT001）。
 * Worker は同時に別の言語を描くので、モジュールの変数にはしない。
 */
export function LocaleProvider({ locale, copy, children }: { locale: Locale; copy: Copy; children: ReactNode }) {
  return (
    <LocaleContext.Provider value={locale}>
      <CopyContext.Provider value={copy}>{children}</CopyContext.Provider>
    </LocaleContext.Provider>
  );
}

export const useLocale = (): Locale => useContext(LocaleContext);

/** 今の言語の画面の文字。 */
export function useCopy(): Copy {
  const copy = useContext(CopyContext);
  if (!copy) throw new Error('useCopy は LocaleProvider の中で使う');
  return copy;
}
