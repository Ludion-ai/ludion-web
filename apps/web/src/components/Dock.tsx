import { Box, ClipboardList, House, PenLine, Store, type LucideIcon } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router';
import { useCopy } from '../hooks/useCopy';
import { useMe } from '../hooks/useMe';
import { useOwnWants } from '../hooks/useOwnWants';
import { useWide } from '../hooks/useWide';
import { attachLens } from '../lib/lens';
import { Avatar } from './Avatar';
import { LanguageLink } from './LanguageLink';
import { LudionMark } from './LudionMark';

type Place = 'home' | 'requests' | 'make' | 'made' | 'products';

const PLACES: { place: Place; to: string; icon: LucideIcon }[] = [
  { place: 'home', to: '/home', icon: House },
  { place: 'requests', to: '/requests', icon: ClipboardList },
  { place: 'make', to: '/make', icon: PenLine },
  { place: 'made', to: '/made', icon: Box },
  { place: 'products', to: '/products', icon: Store },
];

/** 今いる所。道の頭で決める（/requests/<番号> は「頼んだ物」）。どれでもなければ null（アカウントなど）。 */
function placeOf(pathname: string): Place | null {
  const head = pathname.split('/')[1] ?? '';
  return PLACES.find((entry) => entry.to === `/${head}`)?.place ?? null;
}

/** 開いている頼んだ物の番号（/requests/<番号> のとき）。 */
const openWantOf = (pathname: string): string | null => /^\/requests\/([^/]+)/.exec(pathname)?.[1] ?? null;

/**
 * PC の左の列の、頼んだ物（会話の一覧のように、いつも見える。読めた物を全部。列の中でスクロールする）。本人の記録だけ。まだ何もなければ、出さない。
 * 1件のページでは、その行に印。「頼んだ物」の一覧のページ（PC では、いちばん新しい物の中身が出る）では、いちばん新しい行に印。
 */
function RailWants({ pathname }: { pathname: string }) {
  const copy = useCopy();
  const wants = useOwnWants();
  if (!Array.isArray(wants) || wants.length === 0) return null;
  const page = openWantOf(pathname);
  const open = page ?? (pathname === '/requests' ? wants[0].id : null);
  return (
    <section data-rail-wants aria-labelledby="rail-wants" className="mt-6 min-h-0 flex-1 overflow-y-auto overscroll-contain px-3">
      <h2 id="rail-wants" className="px-3 pb-1 text-small font-semibold text-site-fg-2">
        {copy.site.nav.requests}
      </h2>
      <ul>
        {wants.map((item) => (
          <li key={item.id}>
            <Link
              to={`/requests/${item.id}`}
              reloadDocument
              aria-current={item.id === open ? (page ? 'page' : 'true') : undefined}
              className="block truncate rounded-control px-3 py-2 text-body text-site-fg-3 hover:bg-site-hover hover:text-site-fg aria-[current]:bg-site-key aria-[current]:font-semibold aria-[current]:text-site-fg"
            >
              {item.want}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** PC の左の列のいちばん下：言語と、本人（アカウントへ）。 */
function RailFoot() {
  const copy = useCopy();
  const { user } = useMe();
  return (
    <div data-rail-foot className="mt-auto border-t border-site-line px-3 pt-3 pb-4">
      <LanguageLink className="flex h-10 items-center rounded-control px-3 text-body text-site-fg-3 hover:bg-site-hover hover:text-site-fg" />
      <Link to="/account" reloadDocument className="mt-1 flex h-12 items-center gap-3 rounded-control px-2 hover:bg-site-hover">
        {user ? <Avatar url={user.avatar_url} handle={user.handle} size={36} /> : <span aria-hidden="true" className="size-9 shrink-0 rounded-chip bg-site-key" />}
        <span className="min-w-0">
          <span className="block truncate text-body font-semibold text-site-fg">{user ? (user.display_name ?? `@${user.handle}`) : copy.site.nav.account}</span>
          {user && <span className="block truncate text-small text-site-fg-2">{copy.site.nav.account}</span>}
        </span>
      </Link>
    </div>
  );
}

/**
 * ログインした人の行き先（DESIGN003 のドック。DESIGN005 で、PC とモバイルを別の物にした）。ホーム、頼んだ物、作る、作られた物、商品。
 * - PC（1024px から）：画面の左の、高さいっぱいの列（作業の道具の左の列）。上に名前、行き先、本人の頼んだ物の一覧、下に言語と本人。上の帯は出さない。
 * - モバイル：画面の下の、浮いた暗いガラスの帯（電話のアプリの下のタブ。今いる所は白い印）。上には、薄い帯（名前、言語、本人）が残る。
 * HTML は人によって変えないので、いつも HTML に入れ、ログインした人にだけ見せる（index.css の html[data-signed]）。
 * 浮かせるか、横に固めるので、出ても本文は動かない（PC の本文の左の空きは、載る前の印で取る）。中のリンクは、ページを読み直して移る。
 */
export function Dock() {
  const copy = useCopy();
  const text = copy.site.nav;
  const { pathname } = useLocation();
  const at = placeOf(pathname);
  const wide = useWide();
  const ref = useRef<HTMLElement>(null);
  // うしろが曲がって見えるガラスは、モバイルの下の帯だけ（PC の列は、ガラスにしない）
  useEffect(() => (!wide && ref.current ? attachLens(ref.current) : undefined), [wide]);

  return (
    <div data-rail className="lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:w-[248px] lg:flex-col lg:border-r lg:border-site-line lg:bg-site-field">
      <Link to="/" reloadDocument data-rail-brand className="hidden h-16 shrink-0 items-center gap-2 px-6 text-logo font-extrabold tracking-logo text-site-fg lg:flex">
        <LudionMark size={24} />
        {copy.brand}
      </Link>
      <nav
        ref={ref}
        data-dock
        aria-label={text.dock}
        className="fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-30 mx-auto max-w-[440px] rounded-chip p-[5px] max-lg:glass-dock lg:static lg:mx-0 lg:max-w-none lg:rounded-none lg:px-3 lg:py-0"
      >
        <ul className="grid grid-cols-5 lg:flex lg:flex-col lg:gap-0.5">
          {PLACES.map(({ place, to, icon: Icon }) => {
            const current = place === at;
            return (
              <li key={place} className="relative">
                {current && <span data-dock-lens aria-hidden="true" className="absolute inset-0 rounded-chip bg-site-stage-fg shadow-card lg:rounded-control lg:bg-site-key lg:shadow-none" />}
                <Link
                  to={to}
                  reloadDocument
                  aria-current={current ? 'page' : undefined}
                  className={`press relative flex h-14 flex-col items-center justify-center gap-1 rounded-chip text-small whitespace-nowrap lg:h-10 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-control lg:px-3 lg:text-body ${current ? 'font-bold text-site-fg lg:font-semibold' : 'font-semibold text-site-stage-fg lg:font-normal lg:text-site-fg-3 lg:hover:bg-site-hover lg:hover:text-site-fg'}`}
                >
                  <Icon aria-hidden="true" size={20} strokeWidth={current ? 2.4 : 1.8} />
                  <span>{text[place]}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="hidden min-h-0 flex-1 flex-col lg:flex">
        <RailWants pathname={pathname} />
        <RailFoot />
      </div>
    </div>
  );
}
