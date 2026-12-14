// 商品の出し入れ（SOON001）。運営の画面（src/pages/site/OpsPages.tsx）が呼ぶ。口は worker/products.ts。

import type { ProductDraft } from '../data/pages';

/** 下書きも含めた全部。運営でなければ null（Worker は 404 を返す）。 */
export async function fetchAllProducts(): Promise<ProductDraft[] | null> {
  const response = await fetch('/api/review/products');
  if (!response.ok) return null;
  return ((await response.json()) as { products: ProductDraft[] }).products;
}

export type SaveAnswer = { ok: true } | { ok: false; field: string | null };

/** 1つ置く（同じ id があれば直す）。 */
export async function saveProduct(product: ProductDraft): Promise<SaveAnswer> {
  const response = await fetch('/api/review/products', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(product) });
  if (response.ok) return { ok: true };
  const body = (await response.json().catch(() => null)) as { field?: string } | null;
  return { ok: false, field: body?.field ?? null };
}
