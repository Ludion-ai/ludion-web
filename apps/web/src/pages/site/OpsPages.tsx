import { useEffect, useId, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import type { ProductDraft } from '../../data/pages';
import { useCopy } from '../../hooks/useCopy';
import { usePageData } from '../../hooks/usePageData';
import { useResetTitle } from '../../hooks/useResetTitle';
import { fetchAllProducts, saveProduct } from '../../lib/products';
import { NotFound } from '../NotFound';

const ROW_LINK = 'flex h-14 items-center justify-between border-b border-site-line text-input font-semibold text-site-fg hover:underline';
const WHITE_BUTTON = 'inline-flex h-11 items-center justify-center rounded-control border border-site-line-2 bg-site-bg px-4 text-body font-semibold text-site-fg hover:bg-site-hover';
const FIELD = 'mt-1 w-full rounded-control border border-transparent bg-site-field px-3 text-input text-site-fg focus-visible:border-site-primary';
const LABEL = 'block text-small font-semibold text-site-fg';

/** 運営の画面の入口（SOON001）。運営だけ（Worker が、ほかの人には 404 を返す）。いまのサイトの形と、運営の道。 */
export function OpsPage() {
  const copy = useCopy();
  const text = copy.site.ops;
  const page = usePageData();
  useResetTitle();
  useEffect(() => {
    document.title = text.pageTitle;
  }, [text.pageTitle]);
  if (page?.kind !== 'ops') return <NotFound />;

  return (
    <div data-ops className="pb-8 text-body text-site-fg">
      <h1 className="text-title font-bold">{text.heading}</h1>
      <section className="mt-8">
        <h2 className="text-subhead font-semibold">{text.modeHeading}</h2>
        <p data-site-mode={page.mode} className="mt-2">
          {text.modes[page.mode]}
        </p>
        <p className="mt-2 text-small text-site-fg-2">{text.modeNote}</p>
      </section>
      <nav className="mt-10 border-t border-site-line">
        <Link to="/admin/wants" reloadDocument className={ROW_LINK}>
          {text.wants}
          <span data-count="wants" className="text-body font-normal text-site-fg-2">
            {text.counts.wants(page.counts.wants)}
          </span>
        </Link>
        <Link to="/admin/products" reloadDocument className={ROW_LINK}>
          {text.products}
          <span data-count="products" className="text-body font-normal text-site-fg-2">
            {text.counts.products(page.counts.listed, page.counts.drafts)}
          </span>
        </Link>
      </nav>
    </div>
  );
}

const EMPTY: ProductDraft = { id: '', name: '', tagline: null, body: null, price_yen: null, name_en: null, tagline_en: null, body_en: null, status: 'draft', sort: 0 };

type FormState = { id: string; name: string; tagline: string; body: string; price: string; nameEn: string; taglineEn: string; bodyEn: string; sort: string; listed: boolean };

const toForm = (product: ProductDraft): FormState => ({
  id: product.id,
  name: product.name,
  tagline: product.tagline ?? '',
  body: product.body ?? '',
  price: product.price_yen === null ? '' : String(product.price_yen),
  nameEn: product.name_en ?? '',
  taglineEn: product.tagline_en ?? '',
  bodyEn: product.body_en ?? '',
  sort: String(product.sort),
  listed: product.status === 'listed',
});

/** 欄の数字。空は null、整数でなければ NaN（Worker が 400 で落とす）。 */
const numberOf = (text: string): number | null => (text.trim() === '' ? null : /^[0-9]+$/.test(text.trim()) ? Number(text.trim()) : Number.NaN);

function ProductForm({ product, isNew, onSaved }: { product: ProductDraft; isNew: boolean; onSaved: () => void }) {
  const text = useCopy().site.ops.form;
  const id = useId();
  const [form, setForm] = useState<FormState>(() => toForm(product));
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const set = (patch: Partial<FormState>) => setForm((current) => ({ ...current, ...patch }));

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const answer = await saveProduct({
        id: form.id.trim(),
        name: form.name,
        tagline: form.tagline,
        body: form.body,
        price_yen: numberOf(form.price),
        name_en: form.nameEn,
        tagline_en: form.taglineEn,
        body_en: form.bodyEn,
        status: form.listed ? 'listed' : 'draft',
        sort: numberOf(form.sort) ?? 0,
      });
      if (answer.ok) {
        setNotice(text.saved);
        onSaved();
      } else {
        setNotice(answer.field ? text.invalid(answer.field) : text.failed);
      }
    } catch {
      setNotice(text.failed);
    } finally {
      setBusy(false);
    }
  };

  const input = (key: keyof Omit<FormState, 'listed'>, label: string, options: { rows?: number; readOnly?: boolean; numeric?: boolean } = {}) => (
    <div>
      <label htmlFor={`${id}-${key}`} className={LABEL}>
        {label}
      </label>
      {options.rows ? (
        <textarea id={`${id}-${key}`} name={key} rows={options.rows} value={form[key]} onChange={(event) => set({ [key]: event.target.value })} className={`${FIELD} py-2`} />
      ) : (
        <input
          id={`${id}-${key}`}
          name={key}
          type="text"
          inputMode={options.numeric ? 'numeric' : undefined}
          autoComplete="off"
          readOnly={options.readOnly}
          value={form[key]}
          onChange={(event) => set({ [key]: event.target.value })}
          className={`${FIELD} h-11`}
        />
      )}
    </div>
  );

  return (
    <form onSubmit={onSubmit} noValidate data-product-form={isNew ? 'new' : product.id} className="mt-4 flex flex-col gap-4">
      {input('id', text.id, { readOnly: !isNew })}
      {input('name', text.name)}
      {input('tagline', text.tagline)}
      {input('body', text.body, { rows: 5 })}
      {input('price', text.price, { numeric: true })}
      {input('nameEn', text.nameEn)}
      {input('taglineEn', text.taglineEn)}
      {input('bodyEn', text.bodyEn, { rows: 5 })}
      {input('sort', text.sort, { numeric: true })}
      <label className="flex h-11 items-center gap-3 text-body font-semibold">
        <input type="checkbox" name="listed" checked={form.listed} onChange={(event) => set({ listed: event.target.checked })} className="size-5" />
        {text.listed}
      </label>
      <div className="flex items-center gap-4">
        <button type="submit" disabled={busy} className="inline-flex h-11 items-center justify-center rounded-control bg-site-primary px-6 text-body font-semibold text-site-bg disabled:opacity-60">
          {busy ? text.saving : text.save}
        </button>
        <p role="status" className="text-body text-site-fg">
          {notice}
        </p>
      </div>
    </form>
  );
}

type State = { status: 'loading' } | { status: 'error' } | { status: 'ready'; products: ProductDraft[] };

/** 商品の出し入れ（SOON001）。運営だけ。下書きも見える。消すボタンはなく、棚から下ろすときは「棚に並べる」を外す。 */
export function ProductsAdminPage() {
  const copy = useCopy();
  const text = copy.site.ops;
  const [state, setState] = useState<State>({ status: 'loading' });
  const [open, setOpen] = useState<string | null>(null);
  useResetTitle();

  const load = () =>
    fetchAllProducts().then(
      (products) => setState(products ? { status: 'ready', products } : { status: 'error' }),
      () => setState({ status: 'error' }),
    );
  useEffect(() => {
    document.title = text.productsTitle;
    void load();
  }, [text.productsTitle]);

  return (
    <div data-products-admin className="pb-8 text-body text-site-fg">
      <h1 className="text-title font-bold">{text.productsHeading}</h1>
      <p className="mt-2 text-small text-site-fg-2">{text.productsNote}</p>
      {state.status === 'error' && <p className="py-20 text-center text-site-fg-2">{text.form.loadError}</p>}
      {state.status === 'ready' && (
        <>
          {state.products.length === 0 && <p className="py-10 text-center text-site-fg-2">{text.form.empty}</p>}
          <ul className="mt-6 flex flex-col gap-3">
            {state.products.map((product) => (
              <li key={product.id} data-product-row={product.id} className="rounded-control border border-site-line p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold wrap-anywhere">{product.name}</p>
                    <p className="mt-1 text-small text-site-fg-2">
                      /products/{product.id} · {product.status === 'listed' ? text.form.listedMark : text.form.draft}
                    </p>
                  </div>
                  <button type="button" aria-expanded={open === product.id} onClick={() => setOpen(open === product.id ? null : product.id)} className={WHITE_BUTTON}>
                    {text.form.edit}
                  </button>
                </div>
                {open === product.id && <ProductForm product={product} isNew={false} onSaved={load} />}
              </li>
            ))}
          </ul>
          <section className="mt-10 border-t border-site-line pt-6">
            <h2 className="text-subhead font-semibold">{text.form.add}</h2>
            {/* 置いたら、空の欄に戻す（一覧の数が変わると作り直す） */}
            <ProductForm key={state.products.length} product={EMPTY} isNew onSaved={load} />
          </section>
        </>
      )}
    </div>
  );
}
