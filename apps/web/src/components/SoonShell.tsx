import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import { useCopy } from '../hooks/useCopy';
import { useInside } from '../hooks/useSiteMode';
import { trackLocationChange } from '../lib/analytics';
import { LanguageLink } from './LanguageLink';

const FOOT_LINK = 'inline-flex h-11 items-center rounded-key text-small text-site-fg-2 hover:text-site-fg hover:underline';
const HEAD_LINK = 'inline-flex h-11 items-center rounded-key text-body text-site-fg-2 hover:text-site-fg';

/** 運営か。運営にだけ返る値（/api/me の review_pending）で見分ける。HTML には出さず、載った後に読む。 */
function useOperator(enabled: boolean): boolean {
  const [operator, setOperator] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let current = true;
    fetch('/api/me')
      .then((response) => (response.ok ? (response.json() as Promise<{ user: { review_pending?: number } | null }>) : null))
      .then((me) => current && setOperator(me?.user?.review_pending !== undefined))
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [enabled]);
  return operator;
}

/**
 * 準備中のページと、新しいサイトの中の骨組み（SOON001）。上は名前と言語だけ（中では「作る」「商品」も）、下にサイトの情報。
 * 検索、左のナビ、下のタブ、作品の枠は出さない。広い余白、少ない要素。HTML は人によって変えない（運営への道だけ、載った後に足す）。
 * 中のリンクは、ページを読み直して移る（商品の中身は Worker が HTML に入れるため）。
 */
export function SoonShell() {
  const copy = useCopy();
  const inside = useInside();
  const operator = useOperator(inside);
  const location = useLocation();
  useEffect(() => trackLocationChange(), [location]);

  return (
    <div data-soon className="flex min-h-dvh flex-col">
      <header className="flex h-16 items-center justify-between gap-4 px-6 md:h-header md:px-10">
        {/* / は、人によって出すものが違う（準備中のページか、新しいサイトの入口）。Worker に決めさせるので、いつも読み直す */}
        <Link to="/" reloadDocument className="rounded-key text-logo font-extrabold tracking-logo text-site-fg">
          {copy.brand}
        </Link>
        <div className="flex items-center gap-5 md:gap-8">
          {inside && (
            <nav aria-label={copy.site.nav.label} className="flex items-center gap-5 md:gap-8">
              <Link to="/make" reloadDocument className={HEAD_LINK}>
                {copy.site.nav.make}
              </Link>
              <Link to="/products" reloadDocument className={HEAD_LINK}>
                {copy.site.nav.products}
              </Link>
            </nav>
          )}
          <LanguageLink className={HEAD_LINK} />
        </div>
      </header>
      <main className="min-w-0 flex-1 px-6 md:px-10">
        <Outlet />
      </main>
      <footer className="mt-28 border-t border-site-line px-6 py-6 md:mt-40 md:px-10">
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
          <Link to="/account" reloadDocument className={FOOT_LINK}>
            {copy.soon.account}
          </Link>
          {operator && (
            <Link to="/admin" reloadDocument data-ops-link className={FOOT_LINK}>
              {copy.site.nav.ops}
            </Link>
          )}
        </nav>
      </footer>
    </div>
  );
}

/** 文のページ（ログイン、アカウント、プライバシー、運営の画面など）の幅。まん中に置く。 */
export function SoonNarrow() {
  return (
    <div className="mx-auto w-full max-w-[640px] pt-6 md:pt-10">
      <Outlet />
    </div>
  );
}
