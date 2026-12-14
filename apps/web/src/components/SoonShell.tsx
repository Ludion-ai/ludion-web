import { Menu, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import { useCopy, useLocale } from '../hooks/useCopy';
import { MeProvider, useMe } from '../hooks/useMe';
import { usePageData } from '../hooks/usePageData';
import { useInside } from '../hooks/useSiteMode';
import { localizedPath } from '../i18n';
import { trackLocationChange } from '../lib/analytics';
import { keepLight } from '../lib/siteLight';
import { markSigned } from '../lib/signedHint';
import { useLens } from '../hooks/useLens';
import { Avatar } from './Avatar';
import { Dock } from './Dock';
import { LudionMark } from './LudionMark';
import { OwnWantsProvider, isOwnPage } from '../hooks/useOwnWants';
import { LanguageLink } from './LanguageLink';

const FOOT_LINK = 'inline-flex h-11 items-center rounded-key text-small text-site-fg-2 hover:text-site-fg hover:underline';
const HEAD_LINK = 'inline-flex h-11 items-center rounded-key px-1 text-body text-site-stage-fg-2 hover:text-site-stage-fg';
/** 地の色の帯。骨組みの左右の余白の外まで広げる（LP、ハブ、準備中のページの段）。 */
export const BAND = '-mx-6 px-6 md:-mx-10 md:px-10';
/** 上の帯の下に入りこむ段（暗い舞台）の、上の余白。帯（上の空き 12px + 高さ 56px）の分と、その下の空き。 */
export const UNDER_BAR = 'pt-28 md:pt-36 xl:pt-40';

/**
 * 上の帯の右はし：ログインしていれば自分のアカウントへ、していなければログインへ。
 * HTML は人によって変えない。入口（LP）はログインしていない形、ハブはログインしている形で出し、ほかの画面は、答え（/api/me）が来るまで場所だけ取る。
 */

function AccountSlot() {
  const copy = useCopy();
  const locale = useLocale();
  const page = usePageData();
  const { user, ready } = useMe();
  const signedIn = user !== null || (!ready && isOwnPage(page?.kind));
  const known = ready || isOwnPage(page?.kind) || page?.kind === 'landing';
  return (
    // 幅 88px を先に取る。「ログイン」も、この幅に収める（左右 14px。Linux の日本語の書体でも 88px を越えない。DESIGN005）
    <span data-account-slot className="flex w-[88px] shrink-0 justify-end">
      {!known ? null : signedIn ? (
        <Link to="/account" reloadDocument aria-label={copy.site.nav.account} className="press grid size-11 place-items-center rounded-full">
          {user ? <Avatar url={user.avatar_url} handle={user.handle} size={36} /> : <span aria-hidden="true" className="size-9 rounded-chip bg-site-key" />}
        </Link>
      ) : (
        <Link to={`/login?next=${encodeURIComponent(localizedPath(locale, '/home'))}`} reloadDocument className="press inline-flex h-11 items-center rounded-chip bg-site-stage-fg px-3.5 text-body font-semibold whitespace-nowrap text-site-stage">
          {copy.site.nav.login}
        </Link>
      )}
    </span>
  );
}

/** 同じ行き先を、幅が狭いときだけボタンから開く。 */
function PublicNav() {
  const text = useCopy().site.nav;
  const menu = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  const Icon = open ? X : Menu;
  useEffect(() => {
    if (!open) return;
    const closeOutside = (e: PointerEvent) => {
      if (e.target instanceof Node && !menu.current?.contains(e.target)) setOpen(false);
    };
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        menu.current?.querySelector('button')?.focus();
      }
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  return (
    <nav ref={menu} data-bar-nav aria-label={text.label} onBlur={(e) => {
      if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
    }}>
      <button type="button" className="press grid size-11 place-items-center rounded-full lg:hidden" aria-controls="site-links" aria-expanded={open} aria-label={text.label} onClick={() => setOpen(!open)}>
        <Icon aria-hidden="true" size={20} />
      </button>
      <div id="site-links" className="flex items-center gap-6">
        <Link to="/make" reloadDocument className={HEAD_LINK}>{text.make}</Link>
        <Link to="/made" reloadDocument className={HEAD_LINK}>{text.made}</Link>
        <Link to="/products" reloadDocument className={HEAD_LINK}>{text.products}</Link>
      </div>
    </nav>
  );
}

/** ログインと登録。共通の認証画面は保持し、新サイト内だけに外枠を付ける。 */
export function AccessPanel() {
  return (
    <div data-work className="studio-auth">
      <div className="access-mark" aria-hidden="true"><LudionMark /></div>
      <div className="access-form"><Outlet /></div>
    </div>
  );
}

function Frame() {
  const copy = useCopy();
  const inside = useInside();
  const { user, ready, operator } = useMe();
  const location = useLocation();
  const page = usePageData();
  // 段を地の色で分けるページ（入口と、準備中のページ）は、浮いたカプセルの上の帯。ほかの中のページは、作業の形（PC は左の列、モバイルは上下の薄い帯）
  const bands = !inside || page?.kind === 'landing';
  const bar = useRef<HTMLDivElement>(null);
  useLens(bar, { bezel: 14, scale: 30 });
  // ログインした人の印（html の data-signed）を、答え（/api/me）に合わせる。次のページでは、載る前から帯が出る（lib/signedHint.ts）
  useEffect(() => {
    if (inside && ready) markSigned(user !== null);
  }, [inside, ready, user]);
  useEffect(() => trackLocationChange(), [location]);
  // この回はライトだけ（暗い舞台は、明暗の切り替えではなく、段の地の色）
  useEffect(() => keepLight(), []);

  return (
    <div data-soon data-studio={inside ? '' : undefined} data-shell={bands ? 'bands' : 'work'} className="flex min-h-dvh flex-col">
      {bands ? (
        // 入口と準備中のページ：浮いたガラスのカプセル（暗い舞台の上）
        <header className="pointer-events-none sticky top-3 z-30 mt-3 flex h-bar justify-center px-3 md:px-6">
          <div ref={bar} data-bar className="glass-dark pointer-events-auto flex h-full w-full max-w-[1120px] items-center justify-between gap-2 rounded-chip pr-1.5 pl-5 md:pr-2 md:pl-7">
            {/* / は、人によって出すものが違う（入口、ハブ、準備中のページ）。Worker に決めさせるので、いつも読み直す */}
            <Link to="/" reloadDocument className="rounded-key text-logo font-extrabold tracking-logo text-site-stage-fg">
              {inside && <LudionMark />}
              {copy.brand}
            </Link>
            <div className="flex items-center gap-3 md:gap-6">
              {inside && <PublicNav />}
              {/* 準備中のページ（運営でない人）は、今のまま（太さ600）。中のページの字は細くした（DESIGN005） */}
              <LanguageLink className={inside ? HEAD_LINK : `${HEAD_LINK} font-semibold`} />
              {inside && <AccountSlot />}
            </div>
          </div>
        </header>
      ) : (
        // 作業のページ：画面の幅いっぱいの、薄い帯（板にしない）。PC でログインしていれば出さない（左の列が同じ役をする。index.css）
        <header data-top className="sticky top-0 z-30 h-14 border-b border-site-line bg-site-bg/90 backdrop-blur-xl">
          <div data-bar className="mx-auto flex h-full w-full max-w-[1280px] items-center justify-between gap-2 pr-2 pl-5 md:pr-4 md:pl-8">
            <Link to="/" reloadDocument className="rounded-key text-logo font-extrabold tracking-logo">
              <LudionMark size={24} />
              {copy.brand}
            </Link>
            <div className="flex items-center gap-2 md:gap-5">
              <PublicNav />
              <LanguageLink className={HEAD_LINK} />
              <AccountSlot />
            </div>
          </div>
        </header>
      )}
      {/* ログインした人の帯。いつも HTML に入れ、ログインした人にだけ見せる（index.css）。準備中のページ（中に入れない人）には、入れない */}
      {inside && <Dock />}
      {/* 段を地の色で分けるページ（data-bands）は、最初の段が上の帯の下に入りこみ、最後の段が下の帯に付く。ほかのページは、上下に余白を取る */}
      <main className="min-w-0 flex-1 px-6 pb-28 has-[[data-bands]]:-mt-[68px] has-[[data-bands]]:pb-0 has-[[data-work]]:pb-16 md:px-10 md:pb-40 md:has-[[data-work]]:pb-24">
        <Outlet />
      </main>
      <footer data-foot className="bg-site-field px-6 py-8 md:px-10 md:py-10">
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

/**
 * 準備中のページと、新しいサイトの中の骨組み（SOON001。見た目は DESIGN002）。
 * 上は、浮いたガラスのカプセル（名前、中では「作る」「商品」、言語、ログインかアカウント）。下に、サイトの情報の静かな帯。
 * ログインした人には、浮いたガラスの帯（ドック。DESIGN003。components/Dock.tsx）が出る。幅の広い画面では左、狭い画面では下。
 * 検索と作品の枠は出さない。HTML は人によって変えない（本人の情報は、載った後に /api/me で読む）。
 * 中のリンクは、ページを読み直して移る（商品の中身は Worker が HTML に入れるため）。
 */
export function SoonShell() {
  return (
    <MeProvider>
      <OwnWantsProvider>
        <Frame />
      </OwnWantsProvider>
    </MeProvider>
  );
}

/** 文のページ（ログイン、アカウント、プライバシー、運営の画面など）の幅。まん中に置く。 */
export function SoonNarrow() {
  return (
    <div className="mx-auto w-full max-w-[640px] pt-10 md:pt-16">
      <Outlet />
    </div>
  );
}
