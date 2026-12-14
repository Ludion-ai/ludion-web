import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import { WORK, WORK_TITLE } from '../../components/Work';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { PRIMARY_BUTTON, WantForm } from '../../components/WantForm';
import { addSent } from '../../lib/sentWants';
import { useCopy } from '../../hooks/useCopy';
import { usePageData } from '../../hooks/usePageData';
import { NotFound } from '../NotFound';
import { Phrases } from './LandingPage';

/**
 * 商品を置く場所（SOON001）。棚に並んでいる物を、文だけで並べる（名前、ひとこと、目安の値段）。中身は Worker が HTML に入れる（worker/pages.ts）。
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

  return (
    <div data-products data-work className={`${WORK} shelf`}>
      <h1 className={WORK_TITLE}>{text.title}</h1>
      {page.products.length === 0 ? (
        <section className="shelf-empty">
          <h2><Phrases phrases={text.empty.title} /></h2>
          <p>{text.empty.body}</p>
          <Link to="/make" reloadDocument className={PRIMARY_BUTTON}>
            {text.empty.action}
          </Link>
        </section>
      ) : (
        <ul className="shelf-items">
          {page.products.map((product) => (
            <li key={product.id}>
              <Link to={`/products/${product.id}`} reloadDocument data-product={product.id} className="group">
                <span className="min-w-0">
                  <span className="block text-subhead font-bold wrap-anywhere group-hover:underline lg:text-title">{product.name}</span>
                  {product.tagline && <span className="mt-1 block text-body wrap-anywhere text-site-fg-3 lg:text-input">{product.tagline}</span>}
                </span>
                {product.price_yen !== null && <span data-price className="text-body text-site-fg-3 tabular-nums lg:text-input">{text.price(product.price_yen)}</span>}
                <ArrowUpRight aria-hidden="true" size={20} />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p data-not-yet>{copy.site.landing.status.body}</p>
    </div>
  );
}

/** 運営の文だけを表示する。送信するのは希望だけ。注文や決済は行わない。 */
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
    <div data-product-page data-work className={`${WORK} shelf-detail`}>
      <div className="shelf-description">
        <Link to="/products" reloadDocument className="studio-more">
          <ArrowLeft size={16} aria-hidden="true" />{text.back}
        </Link>
        <h1 className={`${WORK_TITLE} mt-4 wrap-anywhere`}>{product.name}</h1>
        {product.tagline && <p className="mt-4 text-subhead wrap-anywhere">{product.tagline}</p>}
        {product.price_yen !== null && <p data-price className="mt-6 text-subhead font-semibold text-site-fg tabular-nums md:text-lead">{text.price(product.price_yen)}</p>}
        {product.body && (
          <div className="shelf-story">
            {product.body.split(/\n{2,}/).map((paragraph, index) => (
              <p key={index} className="wrap-anywhere whitespace-pre-wrap">{paragraph}</p>
            ))}
          </div>
        )}
        <p data-not-yet>{text.notYet}</p>
      </div>
      <section data-want>
        {sent ? (
          <p role="status" className="text-title font-bold">{copy.soon.want.thanks}</p>
        ) : (
          <>
            <h2 className="text-title font-bold">{text.wantHeading}</h2>
            <WantForm
              onSent={(sentWant) => {
                addSent(sentWant);
                setSent(true);
              }}
              initialWant={text.wantText(product.name)}
            />
          </>
        )}
      </section>
    </div>
  );
}