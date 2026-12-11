-- 欲しい物の欄（SOON001）。準備中のページで、欲しい物と、払ってよい値段を集める。
-- 持つのは、本人が欄に書いた文字と、ページの言語、送った日（UTC の日）だけ。
-- メール、IP、UA、名前は持たない。ログインしていても users の id は付けない（だれが送ったかを結ばない）。

CREATE TABLE wants (
  id TEXT PRIMARY KEY,
  -- 欲しい物（1〜1000字）
  want TEXT NOT NULL,
  -- なぜ欲しいか（任意、1000字まで）
  why TEXT,
  -- 今はどうしているか（任意）：enduring、substitute、made、other
  now_doing TEXT,
  -- 払ってよい値段（任意、円の整数、0〜1000000）
  price_yen INTEGER,
  -- 連絡のための X のハンドル（任意、頭の @ なし）
  x_handle TEXT,
  -- 送ったページの言語：ja、en
  lang TEXT NOT NULL,
  -- 送った日（UTC。YYYY-MM-DD）。時刻は持たない
  created_day TEXT NOT NULL
);
CREATE INDEX wants_day ON wants (created_day);
