// 準備中の形（soon）の、運営でない人の道。ブラウザは、この形のページでだけ読む（main.tsx。LIGHT001）
import { Navigate, Route, Routes } from 'react-router';
import { SoonNarrow, SoonShell } from '../components/SoonShell';
import { AccountDeletePage, AccountPage } from '../pages/AccountPage';
import { AboutPage, PrivacyPage, TermsPage } from '../pages/InfoPages';
import { LoginPage } from '../pages/LoginPage';
import { NotFound } from '../pages/NotFound';
import { SoonPage } from '../pages/SoonPage';
import { UnlessNotFound, WantsPage } from './later';

/**
 * 準備中の道（SOON001）。Worker が通す画面（worker/siteMode.ts の SOON_PAGES）と同じ。
 * ほかの道は Worker が / へ移す。ページの中のリンクで来たときも、ここで / へ移す。
 */
export function SoonSite() {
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
