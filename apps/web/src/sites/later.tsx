// サイトの形の間で使う、後から読む画面（sites/）。
import { lazy, Suspense, type ReactNode } from 'react';
import { usePageData } from '../hooks/usePageData';
import { NotFound } from '../pages/NotFound';

// 作り手の画面は、ホームの JS に足さない
export const PostPage = lazy(() => import('../pages/PostPage').then((module) => ({ default: module.PostPage })));
export const MyWorksPage = lazy(() => import('../pages/MyWorksPage').then((module) => ({ default: module.MyWorksPage })));
export const ReviewPage = lazy(() => import('../pages/ReviewPage').then((module) => ({ default: module.ReviewPage })));
export const WantsPage = lazy(() => import('../pages/WantsPage').then((module) => ({ default: module.WantsPage })));
export const OpsPage = lazy(() => import('../pages/site/OpsPages').then((module) => ({ default: module.OpsPage })));
export const ProductsAdminPage = lazy(() => import('../pages/site/OpsPages').then((module) => ({ default: module.ProductsAdminPage })));

export const Later = ({ children }: { children: ReactNode }) => <Suspense fallback={null}>{children}</Suspense>;

/** Worker が 404 と決めたページ（全員に開く前の /new、運営でない人の審査）。画面も出さず、道があることを見せない。 */
export function UnlessNotFound({ children }: { children: ReactNode }) {
  return usePageData()?.kind === 'not-found' ? <NotFound /> : <Later>{children}</Later>;
}
