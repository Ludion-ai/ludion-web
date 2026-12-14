import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router';
import { BottomTabs } from './components/BottomTabs';
import { NoscriptSiteInfo } from './components/NoscriptSiteInfo';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { AccessPanel, SoonNarrow, SoonShell } from './components/SoonShell';
import { AccountProvider } from './hooks/useAccount';
import { OwnWorksProvider } from './hooks/useOwnWorks';
import { usePageData } from './hooks/usePageData';
import { useSiteMode } from './hooks/useSiteMode';
import { trackLocationChange } from './lib/analytics';
import { CreatorPage } from './pages/CreatorPage';
import { Home } from './pages/Home';
import { AccountDeletePage, AccountPage } from './pages/AccountPage';
import { AboutPage, PrivacyPage, TermsPage } from './pages/InfoPages';
import { LoginPage, SignupPage } from './pages/LoginPage';
import { NotFound } from './pages/NotFound';
import { LikedPage, SavedPage } from './pages/SavedPage';
import { SoonPage } from './pages/SoonPage';
import { HubPage } from './pages/site/HubPage';
import { LandingPage } from './pages/site/LandingPage';
import { MadeItemPage, MadePage } from './pages/site/MadePage';
import { MakePage } from './pages/site/MakePage';
import { ProductPage, ProductsPage } from './pages/site/ProductsPage';
import { RequestsPage } from './pages/site/RequestsPage';
import { WorkPage } from './pages/WorkPage';

// 作り手の画面は、ホームの JS に足さない
const PostPage = lazy(() => import('./pages/PostPage').then((module) => ({ default: module.PostPage })));
const MyWorksPage = lazy(() => import('./pages/MyWorksPage').then((module) => ({ default: module.MyWorksPage })));
const ReviewPage = lazy(() => import('./pages/ReviewPage').then((module) => ({ default: module.ReviewPage })));
const WantsPage = lazy(() => import('./pages/WantsPage').then((module) => ({ default: module.WantsPage })));
const OpsPage = lazy(() => import('./pages/site/OpsPages').then((module) => ({ default: module.OpsPage })));
const ProductsAdminPage = lazy(() => import('./pages/site/OpsPages').then((module) => ({ default: module.ProductsAdminPage })));

const Later = ({ children }: { children: ReactNode }) => <Suspense fallback={null}>{children}</Suspense>;

/** Worker が 404 と決めたページ（全員に開く前の /new、運営でない人の審査）。画面も出さず、道があることを見せない。 */
function UnlessNotFound({ children }: { children: ReactNode }) {
  return usePageData()?.kind === 'not-found' ? <NotFound /> : <Later>{children}</Later>;
}

function Shell() {
  const location = useLocation();
  useEffect(() => trackLocationChange(), [location]);

  return (
    <AccountProvider>
      <OwnWorksProvider>
      <Header />
      <div className="flex lg:min-h-[calc(100dvh-var(--spacing-header))]">
        <Sidebar />
        <main className="min-w-0 flex-1 px-6 pt-2 pb-24 md:pt-[13px] lg:pb-10">
          <Outlet />
        </main>
      </div>
      <NoscriptSiteInfo />
      <BottomTabs />
      </OwnWorksProvider>
    </AccountProvider>
  );
}

/**
 * 準備中の道（SOON001）。Worker が通す画面（worker/siteMode.ts の SOON_PAGES）と同じ。
 * ほかの道は Worker が / へ移す。ページの中のリンクで来たときも、ここで / へ移す。
 */
function SoonApp() {
  return (
    <Routes>
      <Route element={<SoonShell />}>
        <Route index element={<SoonPage />} />
        <Route element={<SoonNarrow />}>
          <Route path="login" element={<LoginPage />} />
          <Route path="account" element={<AccountPage />} />
          <Route path="account/delete" element={<AccountDeletePage />} />
          {/* 運営の画面は、運営には中の形で出る（worker/pages.ts）。ここへ来るのは運営でない人だけで、ないページを出す */}
          <Route path="admin" element={<NotFound />} />
          <Route path="admin/products" element={<NotFound />} />
          <Route path="admin/wants" element={<UnlessNotFound><WantsPage /></UnlessNotFound>} />
          <Route path="privacy" element={<PrivacyPage />} />
          <Route path="about" element={<AboutPage />} />
          <Route path="terms" element={<TermsPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

/**
 * 新しいサイトの中の道（SOON001）。最初に見えるのは LP、入ると「作る」と「商品」。骨組みは準備中のページと同じ（中では上に「作る」「商品」が出る）。
 * Worker が通す画面（worker/siteMode.ts の SOON_PAGES と INSIDE_PAGES）と同じ。
 */
function InsideApp() {
  return (
    <Routes>
      <Route element={<SoonShell />}>
        <Route index element={<LandingPage />} />
        <Route path="welcome" element={<LandingPage />} />
        <Route path="home" element={<HubPage />} />
        <Route path="make" element={<MakePage />} />
        <Route path="products" element={<ProductsPage />} />
        <Route path="products/:id" element={<ProductPage />} />
        {/* 頼んだ物（本人だけ）と、作られた物（DESIGN003） */}
        <Route path="requests/:id?" element={<RequestsPage />} />
        <Route path="made" element={<MadePage />} />
        <Route path="made/:slug" element={<MadeItemPage />} />
        <Route element={<AccessPanel />}>
          <Route path="login" element={<LoginPage />} />
          {/* 新しい登録（名前を決める画面）。Worker は live のときだけ通す（worker/siteMode.ts） */}
          <Route path="signup" element={<SignupPage />} />
        </Route>
        <Route path="account" element={<AccountPage />} />
        <Route path="account/delete" element={<div data-work className="leave-account"><AccountDeletePage /></div>} />
        <Route element={<SoonNarrow />}>
          <Route path="admin" element={<UnlessNotFound><OpsPage /></UnlessNotFound>} />
          <Route path="admin/wants" element={<UnlessNotFound><WantsPage /></UnlessNotFound>} />
          <Route path="admin/products" element={<UnlessNotFound><ProductsAdminPage /></UnlessNotFound>} />
          <Route path="privacy" element={<PrivacyPage />} />
          <Route path="about" element={<AboutPage />} />
          <Route path="terms" element={<TermsPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export function App() {
  const site = useSiteMode();
  if (site === 'inside') return <InsideApp />;
  if (site === 'soon') return <SoonApp />;
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<Home />} />
        {/* p/:id/code/<file>（行の住所。WS003）も同じ要素で受ける。ファイルを替えても、ページを載せ直さない（枠を読み直さず、閲覧を数え直さない） */}
        <Route path="p/:id/*" element={<WorkPage />} />
        <Route path="c/:handle" element={<CreatorPage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="signup" element={<SignupPage />} />
        <Route path="account" element={<AccountPage />} />
        <Route path="account/saved" element={<SavedPage />} />
        <Route path="account/likes" element={<LikedPage />} />
        <Route path="account/works" element={<Later><MyWorksPage /></Later>} />
        <Route path="new" element={<UnlessNotFound><PostPage /></UnlessNotFound>} />
        <Route path="admin/review" element={<UnlessNotFound><ReviewPage /></UnlessNotFound>} />
        <Route path="admin/wants" element={<UnlessNotFound><WantsPage /></UnlessNotFound>} />
        <Route path="account/delete" element={<AccountDeletePage />} />
        <Route path="privacy" element={<PrivacyPage />} />
        <Route path="about" element={<AboutPage />} />
        <Route path="terms" element={<TermsPage />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
