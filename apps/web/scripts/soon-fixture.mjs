// 準備中のサーバー（テスト）に、前からいる人を入れる。
// 準備中は新しい登録が止まるので、ログイン、退会、運営の一覧のテストの人は、サーバーを立てる前に入れておく。
import { fakeGitHubId } from './migration-fixture.mjs';

const CREATED_AT = 1_762_000_000_000;

/** 偽の GitHub の login と、Ludion の handle。 */
export const SOON_PEOPLE = {
  member: { login: 'soon-member', handle: 'soon_member', operator: false },
  leaver: { login: 'soon-leaver', handle: 'soon_leaver', operator: false },
  pageLeaver: { login: 'soon-page-leaver', handle: 'soon_page_leaver', operator: false },
  operator: { login: 'soon-operator', handle: 'soon_operator', operator: true },
};

export function soonPeopleSql() {
  return Object.values(SOON_PEOPLE)
    .map(({ login, handle, operator }) => {
      const id = `soon-user-${handle}`;
      return (
        `INSERT INTO users (id, handle, display_name, avatar_url, created_at, is_operator) VALUES ('${id}', '${handle}', NULL, NULL, ${CREATED_AT}, ${operator ? 1 : 0});` +
        `INSERT INTO identities (user_id, provider, subject, label, avatar_url, created_at, last_used_at) VALUES ('${id}', 'github', '${fakeGitHubId(login)}', '${login}', NULL, ${CREATED_AT}, ${CREATED_AT});`
      );
    })
    .join('');
}
