import { Box, ClipboardList, House, PenLine, Store, type LucideIcon } from 'lucide-react';
import { useRef } from 'react';
import { Link, useLocation } from 'react-router';
import { useCopy } from '../hooks/useCopy';
import { useLens } from '../hooks/useLens';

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

/**
 * ログインした人の帯（ドック。DESIGN003）。ホーム、頼んだ物、作る、作られた物、商品。
 * 浮いたガラス。幅 1340px から上は左に縦に、それより狭いと下に横に置く。今いる所は、明るいレンズで示す。
 * HTML は人によって変えないので、いつも HTML に入れ、ログインした人にだけ見せる（index.css の html[data-signed]）。
 * 浮かせるので、出ても画面は動かない。中のリンクは、ページを読み直して移る（骨組みのほかのリンクと同じ）。
 */
export function Dock() {
  const copy = useCopy();
  const text = copy.site.nav;
  const at = placeOf(useLocation().pathname);
  const ref = useRef<HTMLElement>(null);
  useLens(ref);

  return (
    <nav
      ref={ref}
      data-dock
      aria-label={text.dock}
      className="glass-dock fixed bottom-3 left-1/2 z-30 -translate-x-1/2 rounded-picture p-1.5 min-[1340px]:top-1/2 min-[1340px]:bottom-auto min-[1340px]:left-4 min-[1340px]:translate-x-0 min-[1340px]:-translate-y-1/2"
    >
      <ul className="flex min-[1340px]:flex-col">
        {PLACES.map(({ place, to, icon: Icon }) => {
          const current = place === at;
          return (
            <li key={place} className="relative">
              {current && <span data-dock-lens aria-hidden="true" className="lens-pill absolute inset-0 rounded-lens" />}
              <Link
                to={to}
                reloadDocument
                aria-current={current ? 'page' : undefined}
                className="press relative flex h-14 w-[66px] flex-col items-center justify-center gap-1 rounded-lens text-small font-semibold whitespace-nowrap text-site-stage-fg min-[1340px]:h-16 min-[1340px]:w-[72px]"
              >
                <Icon aria-hidden="true" size={20} strokeWidth={current ? 2.4 : 1.8} />
                <span>{text[place]}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
