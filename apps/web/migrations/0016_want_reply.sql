-- 欲しい物に、運営の返事と、進み具合が変わった日を足す（DESIGN003）。
-- 返事は、運営が書いた文。本人の「頼んだ物」のページにだけ出る。行と一緒に消える（取り消し、退会）。
-- 日は UTC の日（YYYY-MM-DD）。時刻は持たない。今ある行は変えない（どれも NULL のまま）。
ALTER TABLE wants ADD COLUMN reply TEXT;
ALTER TABLE wants ADD COLUMN reply_day TEXT;
ALTER TABLE wants ADD COLUMN status_day TEXT;
