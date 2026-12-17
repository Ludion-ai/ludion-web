import { ChevronRight } from 'lucide-react';
import { useEffect } from 'react';
import { Link } from 'react-router';
import { Composer } from '../../components/Composer';
import { Showcase } from '../../components/made/Showcase';
import type { Product } from '../../data/pages';
import { useCopy } from '../../hooks/useCopy';
import { usePageData } from '../../hooks/usePageData';

/**
 * 句の切れ目でだけ折り返す題。
 * 句の終わりの空白（英語）は、句の外に出す。句の中に置くと、行の中でも消えて、次の句とくっつくため。
 */
export function Phrases({ phrases }: { phrases: readonly string[] }) {
  return (
    <>
      {phrases.map((phrase) => [
        <span key={phrase} className="inline-block">
          {phrase.trimEnd()}
        </span>,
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
  useEffect(() => {
    document.title = text.pageTitle;
  }, [text.pageTitle]);

  return (
    <div data-landing data-bands>
      <section data-hero className="entry-hero">
        <h1><Phrases phrases={text.title} /></h1>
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