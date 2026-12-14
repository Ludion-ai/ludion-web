import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { PRIMARY_BUTTON, WantForm } from '../../components/WantForm';
import { addSent } from '../../lib/sentWants';
import { useCopy } from '../../hooks/useCopy';
import { usePageData } from '../../hooks/usePageData';
import { NotFound } from '../NotFound';
import { Phrases } from './LandingPage';

/**
 * 商品を置く場所（SOON001）。棚に並んでいる物を、文だけで並べる。中身は Worker が HTML に入れる（worker/pages.ts）。
 * 架空の商品は置かない。棚が空なら、空だと書いて「作る」へ送る。注文、支払い、カートはない。
 */
export function ProductsPage() {
  const copy = useCopy();
  const text = copy.site.products;
  const page = usePageData();
  useEffect(() => {
    document.title = text.pageTitle;
  }, [text.pageTitle]);
  if (page?.kind !== 'products') return <NotFound />;

  if (page.products.length === 0) {
    return (
      <div data-products className="mx-auto flex max-w-[980px] flex-col items-center pt-20 text-center md:pt-40">
        <h1 className="text-display-sm font-bold text-site-fg md:text-hero xl:text-display">
          <Phrases phrases={text.empty.title} />
        </h1>
        <p className="mt-6 max-w-[620px] text-subhead text-site-fg-2 md:mt-10 md:text-lead">{text.empty.body}</p>
        <Link to="/make" reloadDocument className={`${PRIMARY_BUTTON} mt-10 md:mt-14`}>
          {text.empty.action}
        </Link>
      </div>
    );
  }

  return (
    <div data-products className="mx-auto max-w-[980px] pt-16 md:pt-32">
      <h1 className="text-center text-display-sm font-bold text-site-fg md:text-hero xl:text-display">{text.title}</h1>
      <ul className="mt-16 border-t border-site-line md:mt-28">
        {page.products.map((product) => (
          <li key={product.id} className="border-b border-site-line">
            <Link to={`/products/${product.id}`} reloadDocument data-product={product.id} className="group flex flex-col gap-2 py-10 md:flex-row md:items-baseline md:justify-between md:gap-10 md:py-14">
              <span className="min-w-0">
                <span className="block text-hero-sm font-bold wrap-anywhere text-site-fg group-hover:underline md:text-hero">{product.name}</span>
                {product.tagline && <span className="mt-2 block text-subhead wrap-anywhere text-site-fg-2 md:text-lead">{product.tagline}</span>}
              </span>
              {product.price_yen !== null && <span className="shrink-0 text-subhead text-site-fg-2 md:text-lead">{text.price(product.price_yen)}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * 商品の1つ（SOON001）。名前、ひとこと、目安の値段、説明。まだ買えないと書き、主な動作は「これが欲しいと伝える」の1つ。
 * 説明は文字のまま出す（React が文字として出すので、タグは動かない）。
 */
export function ProductPage() {
  const copy = useCopy();
  const text = copy.site.products;
  const page = usePageData();
  const [sent, setSent] = useState(false);
  const product = page?.kind === 'product' ? page.product : null;
  const title = product ? text.productTitle(product.name) : null;
  useEffect(() => {
    if (title) document.title = title;
  }, [title]);
  if (!product) return <NotFound />;

  return (
    <div data-product-page className="mx-auto max-w-[980px]">
      <section className="flex flex-col items-center pt-16 text-center md:pt-32">
        <h1 className="text-display-sm font-bold wrap-anywhere text-site-fg md:text-hero xl:text-display">{product.name}</h1>
        {product.tagline && <p className="mt-6 max-w-[620px] text-subhead wrap-anywhere text-site-fg-2 md:mt-10 md:text-lead">{product.tagline}</p>}
        {product.price_yen !== null && <p className="mt-6 text-subhead font-semibold text-site-fg md:text-lead">{text.price(product.price_yen)}</p>}
        <p data-not-yet className="mt-4 text-body text-site-fg-2">
          {text.notYet}
        </p>
      </section>

      {product.body && (
        <section className="mx-auto mt-20 flex max-w-[620px] flex-col gap-6 md:mt-32">
          {product.body.split(/\n{2,}/).map((paragraph, index) => (
            <p key={index} className="text-subhead wrap-anywhere whitespace-pre-wrap text-site-fg md:text-lead">
              {paragraph}
            </p>
          ))}
        </section>
      )}

      <section data-want className="mx-auto mt-28 max-w-[560px] text-center md:mt-48">
        {sent ? (
          <p role="status" className="py-10 text-hero-sm font-bold text-site-fg md:text-hero">
            {copy.soon.want.thanks}
          </p>
        ) : (
          <>
            <h2 className="text-title font-bold text-site-fg md:text-hero-sm">{text.wantHeading}</h2>
            <div className="mt-10 md:mt-14">
              <WantForm
                onSent={(sentWant) => {
                  // 「作る」の画面で見返せるように、この端末に控えを残す
                  addSent(sentWant);
                  setSent(true);
                }}
                initialWant={text.wantText(product.name)}
              />
            </div>
          </>
        )}
      </section>

      <p className="mt-16 text-center">
        <Link to="/products" reloadDocument className="inline-flex h-11 items-center rounded-key text-body text-site-fg-2 hover:text-site-fg hover:underline">
          {text.back}
        </Link>
      </p>
    </div>
  );
}
