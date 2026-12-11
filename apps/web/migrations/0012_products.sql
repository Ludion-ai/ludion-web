-- 商品の棚（SOON001）。新しいサイトの「商品」に並べる物。運営だけが出し入れする（worker/products.ts）。
-- 人の情報は持たない。値段は目安で、注文や支払いの仕組みはまだない。

CREATE TABLE products (
  -- 道に出る名前（/products/<id>）。英小文字、数字、-
  id TEXT PRIMARY KEY,
  -- 名前（1〜80字）
  name TEXT NOT NULL,
  -- ひとこと（任意、160字まで）
  tagline TEXT,
  -- 説明（任意、4000字まで）。文字のまま置き、出すときにエスケープする
  body TEXT,
  -- 目安の値段（任意、円の整数）
  price_yen INTEGER,
  -- 英語のページの文（任意。なければ日本語の文を出す）
  name_en TEXT,
  tagline_en TEXT,
  body_en TEXT,
  -- draft（運営だけに見える）か listed（棚に並ぶ）
  status TEXT NOT NULL DEFAULT 'draft',
  -- 並べる順（小さい方が先）
  sort INTEGER NOT NULL DEFAULT 0,
  -- 作った日と直した日（UTC。YYYY-MM-DD）
  created_day TEXT NOT NULL,
  updated_day TEXT NOT NULL
);
CREATE INDEX products_shelf ON products (status, sort);
