import { useEffect } from 'react';
import { Link } from 'react-router';
import { PRIMARY_BUTTON } from '../../components/WantForm';
import { useCopy } from '../../hooks/useCopy';
import { usePageData } from '../../hooks/usePageData';

/** 句の切れ目でだけ折り返す題。 */
export function Phrases({ phrases }: { phrases: readonly string[] }) {
  return (
    <>
      {phrases.map((phrase) => (
        <span key={phrase} className="inline-block">
          {phrase}
        </span>
      ))}
    </>
  );
}

/**
 * 新しいサイトの入口（LP。SOON001）。最初に見える1枚。文だけで、絵は使わない。
 * 広い余白、少ない要素、はっきりした文字の大小。主な動作は「作りはじめる」の1つ（上と下に同じものを置く）。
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
    <div data-landing className="mx-auto max-w-[980px]">
      <section className="flex flex-col items-center pt-20 text-center md:pt-40">
        <h1 className="text-display-sm font-bold text-site-fg md:text-display">
          <Phrases phrases={text.title} />
        </h1>
        <p className="mt-6 max-w-[620px] text-subhead text-site-fg-2 md:mt-10 md:text-lead">{text.lead}</p>
        <Link to="/make" reloadDocument className={`${PRIMARY_BUTTON} mt-10 md:mt-14`}>
          {text.start}
        </Link>
        <Link to="/products" reloadDocument className="mt-3 inline-flex h-11 items-center rounded-key text-body text-site-fg-2 hover:text-site-fg hover:underline">
          {text.seeProducts}
        </Link>
      </section>

      <ol className="mt-32 flex flex-col gap-28 md:mt-64 md:gap-56">
        {text.steps.map((step, index) => (
          <li key={step.title} className="flex flex-col items-center text-center">
            <p className="text-body font-semibold text-site-fg-2">{index + 1}</p>
            <h2 className="mt-3 text-hero-sm font-bold text-site-fg md:mt-4 md:text-hero">{step.title}</h2>
            <p className="mt-4 max-w-[520px] text-subhead text-site-fg-2 md:mt-6 md:text-lead">{step.body}</p>
          </li>
        ))}
      </ol>

      <section className="mt-32 text-center md:mt-64">
        <h2 className="text-hero-sm font-bold text-site-fg md:text-hero">
          <Phrases phrases={text.freedom} />
        </h2>
      </section>

      {products.length > 0 && (
        <section data-shelf className="mt-32 md:mt-64">
          <h2 className="text-center text-title font-bold text-site-fg md:text-hero-sm">{text.shelf.title}</h2>
          <ul className="mt-10 border-t border-site-line md:mt-16">
            {products.map((product) => (
              <li key={product.id} className="border-b border-site-line">
                <Link to={`/products/${product.id}`} reloadDocument className="group flex flex-col gap-1 py-8 md:flex-row md:items-baseline md:justify-between md:gap-10 md:py-10">
                  <span className="min-w-0">
                    <span className="block text-title font-bold wrap-anywhere text-site-fg group-hover:underline md:text-hero-sm">{product.name}</span>
                    {product.tagline && <span className="mt-1 block text-body wrap-anywhere text-site-fg-2 md:text-subhead">{product.tagline}</span>}
                  </span>
                  {product.price_yen !== null && <span className="shrink-0 text-body text-site-fg-2 md:text-subhead">{copy.site.products.price(product.price_yen)}</span>}
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-center">
            <Link to="/products" reloadDocument className="inline-flex h-11 items-center rounded-key text-body text-site-fg-2 hover:text-site-fg hover:underline">
              {text.shelf.all}
            </Link>
          </p>
        </section>
      )}

      <section data-status className="mt-32 flex flex-col items-center text-center md:mt-64">
        <h2 className="text-title font-bold text-site-fg md:text-hero-sm">{text.status.title}</h2>
        <p className="mt-4 max-w-[520px] text-subhead text-site-fg-2 md:mt-6 md:text-lead">{text.status.body}</p>
        <Link to="/make" reloadDocument className={`${PRIMARY_BUTTON} mt-10 md:mt-14`}>
          {text.start}
        </Link>
      </section>
    </div>
  );
}
