// 今までの形（open。UI の作品の場）の道。ブラウザは、この形のページでだけ読む（main.tsx。LIGHT001）
import { useEffect } from 'react';
import { Outlet, Route, Routes, useLocation } from 'react-router';
import { BottomTabs } from '../components/BottomTabs';
import { Header } from '../components/Header';
import { NoscriptSiteInfo } from '../components/NoscriptSiteInfo';
import { Sidebar } from '../components/Sidebar';
import { AccountProvider } from '../hooks/useAccount';
import { OwnWorksProvider } from '../hooks/useOwnWorks';
import { trackLocationChange } from '../lib/analytics';
import { AccountDeletePage, AccountPage } from '../pages/AccountPage';
import { CreatorPage } from '../pages/CreatorPage';
import { Home } from '../pages/Home';
import { AboutPage, PrivacyPage, TermsPage } from '../pages/InfoPages';
import { LoginPage, SignupPage } from '../pages/LoginPage';
import { NotFound } from '../pages/NotFound';
import { LikedPage, SavedPage } from '../pages/SavedPage';
import { WorkPage } from '../pages/WorkPage';
import { Later, MyWorksPage, PostPage, ReviewPage, UnlessNotFound, WantsPage } from './later';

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

export function OpenSite() {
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
