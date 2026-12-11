import { useEffect } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import { useCopy } from '../hooks/useCopy';
import { trackLocationChange } from '../lib/analytics';
import { LanguageLink } from './LanguageLink';

const FOOT_LINK = 'inline-flex h-11 items-center rounded-key text-small text-site-fg-2 hover:text-site-fg hover:underline';

/**
 * 準備中の骨組み（SOON001）。上は名前と言語だけ、下にサイトの情報。検索、左のナビ、下のタブ、作品の枠は出さない。
 * HTML は人によって変えない（ログインしているかも読まない）。
 */
export function SoonShell() {
  const copy = useCopy();
  const location = useLocation();
  useEffect(() => trackLocationChange(), [location]);

  return (
    <div data-soon className="flex min-h-dvh flex-col">
      <header className="flex h-16 items-center justify-between px-6 md:h-header md:px-10">
        <Link to="/" className="rounded-key text-logo font-extrabold tracking-logo text-site-fg">
          {copy.brand}
        </Link>
        <LanguageLink className="inline-flex h-11 items-center rounded-key text-body text-site-fg-2 hover:text-site-fg" />
      </header>
      <main className="min-w-0 flex-1 px-6 md:px-10">
        <Outlet />
      </main>
      <footer className="mt-24 border-t border-site-line px-6 py-6 md:mt-32 md:px-10">
        <nav aria-label={copy.siteInfo.label} className="mx-auto flex max-w-[980px] flex-wrap justify-center gap-x-6">
          <Link to="/privacy" className={FOOT_LINK}>
            {copy.siteInfo.privacy}
          </Link>
          <Link to="/about" className={FOOT_LINK}>
            {copy.siteInfo.about}
          </Link>
          <Link to="/terms" className={FOOT_LINK}>
            {copy.siteInfo.terms}
          </Link>
          {/* 今の利用者のため。ログインしていなければ、行った先がログインの画面へ送る */}
          <Link to="/account" className={FOOT_LINK}>
            {copy.soon.account}
          </Link>
        </nav>
      </footer>
    </div>
  );
}

/** 準備中の、文のページ（ログイン、アカウント、プライバシーなど）の幅。まん中に置く。 */
export function SoonNarrow() {
  return (
    <div className="mx-auto w-full max-w-[640px] pt-6 md:pt-10">
      <Outlet />
    </div>
  );
}
