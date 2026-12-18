// 新しいサイトの中（inside）の道。ブラウザは、この形のページでだけ読む（main.tsx。LIGHT001）
import { Navigate, Route, Routes } from 'react-router';
import { AccessPanel, SoonNarrow, SoonShell } from '../components/SoonShell';
import { AccountDeletePage, AccountPage } from '../pages/AccountPage';
import { AboutPage, PrivacyPage, TermsPage } from '../pages/InfoPages';
import { LoginPage, SignupPage } from '../pages/LoginPage';
import { HubPage } from '../pages/site/HubPage';
import { LandingPage } from '../pages/site/LandingPage';
import { MadeItemPage, MadePage } from '../pages/site/MadePage';
import { MakePage } from '../pages/site/MakePage';
import { ProductPage, ProductsPage } from '../pages/site/ProductsPage';
import { RequestsPage } from '../pages/site/RequestsPage';
import { OpsPage, ProductsAdminPage, UnlessNotFound, WantsPage } from './later';

/**
 * 新しいサイトの中の道（SOON001）。最初に見えるのは LP、入ると「作る」と「商品」。骨組みは準備中のページと同じ（中では上に「作る」「商品」が出る）。
 * Worker が通す画面（worker/siteMode.ts の SOON_PAGES と INSIDE_PAGES）と同じ。
 */
export function InsideSite() {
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
