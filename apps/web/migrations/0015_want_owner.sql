-- 欲しい物を、送った本人に結ぶ（DESIGN002。12/14 に CEO が決定）。
-- - user_id：ログインして送ったときだけ、本人の users.id。ログインしていない人の物は NULL のまま（前と同じ）。
--   本人のハブ（/home）に「自分が頼んだ物」として出すためにだけ使う。運営の一覧と CSV には出さない。
--   退会したら、その人の行ごと消す（worker/account.ts）。本人が1つずつ取り消すこともできる。
-- - status：進み具合。運営が手で変える（worker/review.ts）。まだ起きていない工程を、画面に進んだ物として出さない。
--   received（受け取った）、read（運営が読んだ）、designing（設計している）、making（作っている）、shipped（送った）
-- メール、IP、UA、名前は、今までどおり持たない。

ALTER TABLE wants ADD COLUMN user_id TEXT;
ALTER TABLE wants ADD COLUMN status TEXT NOT NULL DEFAULT 'received';
CREATE INDEX wants_user ON wants (user_id) WHERE user_id IS NOT NULL;
