import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import { useCopy } from '../hooks/useCopy';
import { useInside } from '../hooks/useSiteMode';
import { trackLocationChange } from '../lib/analytics';
import { keepLight } from '../lib/siteLight';
import { LanguageLink } from './LanguageLink';

const FOOT_LINK = 'inline-flex h-11 items-center rounded-key text-small text-site-fg-2 hover:text-site-fg hover:underline';
const HEAD_LINK = 'inline-flex h-11 items-center rounded-key text-body text-site-fg-3 hover:text-site-fg';
/** 地の色の帯。骨組みの左右の余白の外まで広げる（LP と準備中のページの段）。 */
export const BAND = '-mx-6 px-6 md:-mx-10 md:px-10';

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
 * 上の帯は薄く、地が少し透けて、うしろがぼけ、スクロールしても上に残る。下は静かな地の色の帯（線で区切らない。DESIGN001）。
 * 中のリンクは、ページを読み直して移る（商品の中身は Worker が HTML に入れるため）。
 */
export function SoonShell() {
  const copy = useCopy();
  const inside = useInside();
  const operator = useOperator(inside);
  const location = useLocation();
  useEffect(() => trackLocationChange(), [location]);
  // この回はライトだけ
  useEffect(() => keepLight(), []);

  return (
    <div data-soon className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 flex h-bar items-center justify-between gap-4 bg-site-bg/92 px-6 backdrop-blur-[20px] backdrop-saturate-150 supports-[backdrop-filter:blur(1px)]:bg-site-bg/80 md:px-10">
        {/* / は、人によって出すものが違う（準備中のページか、新しいサイトの入口）。Worker に決めさせるので、いつも読み直す */}
        <Link to="/" reloadDocument className="rounded-key text-logo font-extrabold tracking-logo text-site-fg">
          {copy.brand}
        </Link>
        <div className="flex items-center gap-6 md:gap-8">
          {inside && (
            <nav aria-label={copy.site.nav.label} className="flex items-center gap-6 md:gap-8">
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
      {/* 段を地の色で分けるページ（data-bands）は、最後の段が下の帯に付く。ほかのページは、下に余白を取る */}
      <main className="min-w-0 flex-1 px-6 pb-28 has-[[data-bands]]:pb-0 md:px-10 md:pb-40">
        <Outlet />
      </main>
      <footer className="bg-site-field px-6 py-8 md:px-10 md:py-10">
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
