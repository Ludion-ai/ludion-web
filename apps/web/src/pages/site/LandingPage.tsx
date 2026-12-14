import { ArrowUpRight } from 'lucide-react';
import { useEffect } from 'react';
import { Link } from 'react-router';
import { Composer } from '../../components/Composer';
import { Reveal } from '../../components/Reveal';
import { Showcase } from '../../components/made/Showcase';
import { StudioImage } from '../../components/made/StudioImage';
import type { Product } from '../../data/pages';
import { useCopy } from '../../hooks/useCopy';
import { usePageData } from '../../hooks/usePageData';
import { MADE } from '../../made';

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
        <h2 className="text-subhead font-bold">{text.title}</h2>
        <Link to="/products" reloadDocument className="studio-more">
          {text.all}<ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </div>
      <ul className="mt-2">
        {products.map((product) => (
          <li key={product.id} className="border-t border-site-line-2">
            <Link to={`/products/${product.id}`} reloadDocument className="group flex min-h-14 items-center justify-between gap-4 py-4">
              <span className="min-w-0 wrap-anywhere">
                <span className="block text-input font-semibold group-hover:underline">{product.name}</span>
                {product.tagline && <span className="mt-1 block text-body text-site-fg-3">{product.tagline}</span>}
              </span>
              <ArrowUpRight size={18} aria-hidden="true" className="shrink-0" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** 最初は、自分の言葉を書く。下に進むと本物の設計と、いまの受付範囲を確かめられる。 */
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
        <ul className="entry-examples">
          {MADE.filter(({ slug }) => slug !== 'keypad-4').map(({ slug }) => (
            <li key={slug}>
              <Link to={`/made/${slug}`} reloadDocument className="group">
                <StudioImage slug={slug} sizes="(min-width: 1024px) 240px, 92px" decorative />
                <span className="group-hover:underline">{copy.site.made.items[slug].name}</span>
                <ArrowUpRight aria-hidden="true" size={18} />
              </Link>
            </li>
          ))}
        </ul>
        <RenderNote className="text-center text-site-fg-3">{text.made.note}</RenderNote>
        <Shelf products={products} />
      </div>

      <section data-steps className="entry-steps">
        <ol>
          {text.steps.map((step, i) => (
            <li key={step.title}>
              <Reveal>
                <span className="text-body font-semibold tabular-nums" aria-hidden="true">0{i + 1}</span>
                <h2>{step.title}</h2>
                <p>{step.body}</p>
              </Reveal>
            </li>
          ))}
        </ol>
      </section>

      <div className="entry-policy">
        <section data-freedom>
          <h2><Phrases phrases={text.freedom} /></h2>
        </section>
        <section data-limits>
          <h2><Phrases phrases={text.limits.title} /></h2>
          <ol>
            {text.limits.items.map((item, index) => (
              <li key={item}>
                <span aria-hidden="true">{index + 1}</span>{item}
              </li>
            ))}
          </ol>
          <p>{text.limits.rest}</p>
        </section>
      </div>

      <section data-status className="entry-status">
        <Reveal className="flex w-full flex-col items-center">
          <h2>{text.status.title}</h2>
          <p className="entry-lead">{text.status.body}</p>
          <Composer className="studio-composer" />
        </Reveal>
      </section>
    </div>
  );
}