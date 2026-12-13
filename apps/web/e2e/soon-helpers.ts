// 準備中のサーバーのテスト（soon.spec.ts、want.spec.ts、shots-soon.spec.ts）で共通のもの。

import { expect, type Page } from '@playwright/test';
import { SOON_PEOPLE } from '../scripts/soon-fixture.mjs';
import { ownOrigin, Visitor } from './visitor';

/**
 * GitHub のログインを最後まで通す（偽の GitHub）。戻り先がこのテストのサーバーであることを確かめてから開く。
 * wrangler dev は、設定に routes があると Worker に見せる URL を本番の名前に書き換える（scripts/test-server.mjs で外している）。
 * 外し忘れても、ここで止まり、本番へは要求を出さない。
 */
export async function loginAs(visitor: Visitor, login: string) {
  const start = await visitor.fetch('/auth/github?next=/');
  const authorize = new URL(start.headers.get('location')!);
  expect(new URL(authorize.searchParams.get('redirect_uri')!).origin).toBe(ownOrigin());
  authorize.searchParams.set('login_as', login);
  const back = await fetch(authorize, { redirect: 'manual' });
  const callback = new URL(back.headers.get('location')!);
  expect(callback.origin).toBe(ownOrigin());
  return visitor.fetch(callback.pathname + callback.search);
}

/** ブラウザが、手元のサーバーのほかへ要求を出さないようにする（本番の名前へ移るような誤りがあっても、外へ出ない）。 */
export const keepLocal = (page: Page) =>
  page.route(
    (url) => !['127.0.0.1', 'localhost'].includes(url.hostname),
    (route) => route.abort(),
  );

/** その人としてログインしたブラウザにする（偽の GitHub）。 */
export async function signInAs(page: Page, login: string) {
  const visitor = new Visitor();
  expect((await loginAs(visitor, login)).status).toBe(302);
  await page.context().addCookies([{ name: 'ld_session', value: visitor.cookies.get('ld_session')!, url: ownOrigin() }]);
  return visitor;
}

/** 運営としてログインしたブラウザにする（偽の GitHub）。 */
export const signInOperator = (page: Page) => signInAs(page, SOON_PEOPLE.operator.login);
