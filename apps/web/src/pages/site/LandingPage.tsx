import { ChevronRight } from 'lucide-react';
import { type RefObject, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Composer } from '../../components/Composer';
import { Showcase } from '../../components/made/Showcase';
import type { Product } from '../../data/pages';
import { useCopy } from '../../hooks/useCopy';
import { usePageData } from '../../hooks/usePageData';

/**
 * 句の切れ目でだけ折り返す題。
 * 句の終わりの空白（英語）は、句の外に出す。句の中に置くと、行の中でも消えて、次の句とくっつくため。
 * rise：句ごとに、下からせり上がって現れる（DESIGN006。入口、ハブ、作るの問い）。句の外の枠で切るので、字は薄くしない。
 * 準備中のページは rise を付けない（見た目を変えない）。
 */
export function Phrases({ phrases, rise = false }: { phrases: readonly string[]; rise?: boolean }) {
  return (
    <>
      {phrases.map((phrase) => [
        rise ? (
          <span key={phrase} className="rise">
            <span>{phrase.trimEnd()}</span>
          </span>
        ) : (
          <span key={phrase} className="inline-block">
            {phrase.trimEnd()}
          </span>
        ),
        phrase.endsWith(' ') ? ' ' : null,
      ])}
    </>
  );
}

/** 準備中のページで使う題と説明の幅。 */
export const STAGE_TITLE = 'text-display-sm font-bold md:text-hero lg:text-display xl:text-mega';
export const LEAD = 'max-w-[35em] text-read md:text-lead';

/** 絵の近くの小さな1行：設計の絵で、実物の写真ではない。色は置く面が決める。 */
export function RenderNote({ children, className = '' }: { children: string; className?: string }) {
  return (
    <p data-render-note className={`text-small ${className}`}>
      {children}
    </p>
  );
}

/**
 * 最初の段のうしろの墨の面は、ゆっくり流れる（DESIGN006）。段が画面の外にあるとき、タブが隠れているときは止める（CLAUDE.md「動きの決まり」）。
 * 止めるのは CSS の animation-play-state で、ここは印を付けるだけ。
 */
function useStill(target: RefObject<HTMLElement | null>) {
  const [still, setStill] = useState(false);
  useEffect(() => {
    const node = target.current;
    if (!node) return;
    let seen = true;
    const update = () => setStill(!seen || document.hidden);
    const watcher = new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting;
      update();
    });
    watcher.observe(node);
    document.addEventListener('visibilitychange', update);
    return () => {
      watcher.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
  }, [target]);
  return still;
}

/** 運営が並べたときだけ、棚への入口をつくる。 */
export function Shelf({ products }: { products: Product[] }) {
  const text = useCopy().site.landing.shelf;
  if (products.length === 0) return null;
  return (
    <section data-shelf className="mb-8">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-body font-semibold">{text.title}</h2>
        <Link to="/products" reloadDocument className="studio-more">
          {text.all}
        </Link>
      </div>
      <ul className="mt-2">
        {products.map((product) => (
          <li key={product.id} className="border-t border-site-line-2">
            <Link to={`/products/${product.id}`} reloadDocument className="group flex min-h-14 items-center justify-between gap-4 py-4">
              <span className="min-w-0 wrap-anywhere">
                <span className="block text-input group-hover:underline">{product.name}</span>
                {product.tagline && <span className="mt-1 block text-body text-site-fg-3">{product.tagline}</span>}
              </span>
              <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-site-fg-3" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * 最初は、自分の言葉を書く。下に進むと本物の設計と、止めるときの決まりを確かめられる。
 * DESIGN006 で、題の1文をくり返すだけの3つの段、小さな3つの物、最後の段（2つ目の書く欄）を外した（12/15 の CEO の「削れるものは全部削る」）。
 */
export function LandingPage() {
  const copy = useCopy();
  const text = copy.site.landing;
  const page = usePageData();
  const products = page?.kind === 'landing' ? page.products : [];
  const hero = useRef<HTMLElement>(null);
  const still = useStill(hero);
  useEffect(() => {
    document.title = text.pageTitle;
  }, [text.pageTitle]);

  return (
    <div data-landing data-bands data-still={still ? '' : undefined}>
      <section ref={hero} data-hero className="entry-hero">
        <h1><Phrases phrases={text.title} rise /></h1>
        <p className="entry-lead">{text.lead}</p>
        <Composer className="studio-composer" />
        <p className="studio-hint">{copy.site.studio.accepting}</p>
      </section>

      <div className="entry-work">
        <Showcase />
        <Shelf products={products} />
      </div>

      <div className="entry-policy">
        <section data-freedom>
          <h2><Phrases phrases={text.freedom} /></h2>
        </section>
        <section data-limits>
          <h2><Phrases phrases={text.limits.title} /></h2>
          <ol>
            {text.limits.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ol>
          <p>{text.limits.rest}</p>
        </section>
      </div>
    </div>
  );
}