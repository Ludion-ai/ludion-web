import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';
import { Agent, setGlobalDispatcher } from 'undici';

/**
 * テストの Node の fetch は、接続を使い回さない（この設定は runner と各 worker の両方で読まれる）。
 * テストは wrangler d1 execute を execFileSync で呼び、その間 Node が止まる。GitHub Actions の機械では数回で5秒を超え、
 * その間にサーバー（vite preview）が使い回しの接続を閉じても気づけず、次の fetch が閉じた接続に書いて
 * 「fetch failed（other side closed、EPIPE）」で落ちる（docs/reports/CI001.md）。pipelining 0 は keep-alive を切る。
 */
setGlobalDispatcher(new Agent({ pipelining: 0 }));

/**
 * テスト専用のポート。開発用の preview（4173）や npm run lcp（4174）とぶつからない。
 * reuseExistingServer を切っているので、古いビルドや終わりかけのサーバーで走ることはない。
 * ポートが使われていれば、黙って走らずにその場で失敗する。
 * ほかの worktree のテストと同時に走らせるときは、LD_TEST_PORT_BASE で全部をずらす。
 */
const PORT = Number(process.env.LD_TEST_PORT_BASE ?? 4175);
const BASE_URL = `http://127.0.0.1:${PORT}/`;
/** ld upload のテストのサーバー。作品が増減するので、seed の50作品を見るテストと分ける。 */
const UPLOAD_PORT = PORT + 1;
const UPLOAD_URL = `http://127.0.0.1:${UPLOAD_PORT}/`;
/** 作品のページのテストのサーバー。開発のデータ全部が入る。開くと閲覧数が増えるので、ホームのテストと分ける。 */
const PAGES_PORT = PORT + 3;
const PAGES_URL = `http://127.0.0.1:${PAGES_PORT}/`;
/** ログイン、いいね、しおりのテストのサーバー。いいねの数と D1 の行が動くので、ほかのテストと分ける。 */
const ACCOUNTS_PORT = PORT + 5;
const ACCOUNTS_URL = `http://127.0.0.1:${ACCOUNTS_PORT}/`;
/** 手元の偽の GitHub（scripts/fake-github.mjs）。 */
const GITHUB_PORT = PORT + 4;
/** 手元の偽の Google（scripts/fake-google.mjs）。 */
const GOOGLE_PORT = PORT + 7;
/** パスキーのテストのサーバー。パスキーは IP アドレスでは動かないので、localhost で開く（RP ID は localhost）。 */
const PASSKEY_PORT = PORT + 8;
const PASSKEY_URL = `http://localhost:${PASSKEY_PORT}/`;
/** 今の本番と同じ形から移したサーバー（scripts/migration-fixture.mjs、docs/tasks/T020.md「4」）。 */
const MIGRATION_PORT = PORT + 6;
const MIGRATION_URL = `http://127.0.0.1:${MIGRATION_PORT}/`;
/** SITE_MODE が "soon" のサーバー（準備中と、運営だけが入れる新しいサイト）。ほかのサーバーは "open" で動く。 */
const SOON_PORT = PORT + 9;
const SOON_URL = `http://127.0.0.1:${SOON_PORT}/`;
/** 同じ "soon" で、LP の1段目を案 B（物が主役）にしたサーバー（DESIGN001）。値はテスト用のサーバーにだけある。 */
const LIVE_PORT = PORT + 10;
const LIVE_URL = `http://127.0.0.1:${LIVE_PORT}/`;

/** テストの D1 と R2 は、毎回作り直す使い捨ての場所に置く（開発用の .wrangler/state には触らない）。 */
const PERSIST_DIR = join(import.meta.dirname, '.wrangler/test-state');
const UPLOAD_PERSIST_DIR = join(import.meta.dirname, '.wrangler/test-upload-state');
const PAGES_PERSIST_DIR = join(import.meta.dirname, '.wrangler/test-pages-state');
const ACCOUNTS_PERSIST_DIR = join(import.meta.dirname, '.wrangler/test-accounts-state');
const MIGRATION_PERSIST_DIR = join(import.meta.dirname, '.wrangler/test-migration-state');
const PASSKEY_PERSIST_DIR = join(import.meta.dirname, '.wrangler/test-passkey-state');
const SOON_PERSIST_DIR = join(import.meta.dirname, '.wrangler/test-soon-state');
const LIVE_PERSIST_DIR = join(import.meta.dirname, '.wrangler/test-live-state');

/**
 * 管理トークン。Worker は apps/web/.dev.vars があればそれだけを読み、なければ環境変数 ADMIN_TOKEN を読む
 * （wrangler.jsonc の secrets.required）。テストもその値を使う。
 * .dev.vars がないときは、走らせるたびにランダムに作る（テストの worker にも環境変数で引き継ぐ）。
 */
function adminToken(): string {
  const devVars = join(import.meta.dirname, '.dev.vars');
  if (existsSync(devVars)) {
    const m = /^\s*ADMIN_TOKEN\s*=\s*(.*?)\s*$/m.exec(readFileSync(devVars, 'utf8'));
    if (m) return m[1].replace(/^(['"`])(.*)\1$/, '$2');
  }
  process.env.LD_TEST_ADMIN_TOKEN ??= `test-${randomBytes(16).toString('hex')}`;
  return process.env.LD_TEST_ADMIN_TOKEN;
}
process.env.LD_TEST_ADMIN_TOKEN = adminToken();
process.env.LD_TEST_PERSIST_DIR = UPLOAD_PERSIST_DIR;
process.env.LD_TEST_ACCOUNTS_PERSIST_DIR = ACCOUNTS_PERSIST_DIR;
process.env.LD_TEST_MIGRATION_PERSIST_DIR = MIGRATION_PERSIST_DIR;
process.env.LD_TEST_PASSKEY_PERSIST_DIR = PASSKEY_PERSIST_DIR;
process.env.LD_TEST_SOON_PERSIST_DIR = SOON_PERSIST_DIR;
process.env.LD_TEST_LIVE_PERSIST_DIR = LIVE_PERSIST_DIR;
// 準備中のテストが、今までの形（open）のサーバーにも聞けるように
process.env.LD_TEST_OPEN_URL = BASE_URL;
process.env.LD_TEST_GITHUB_PORT = String(GITHUB_PORT);
process.env.LD_TEST_GOOGLE_PORT = String(GOOGLE_PORT);

// 本番と同じビルドを試す。書体の先読みや CLS は、開発サーバーでは正しく測れない。
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  // GitHub Actions（.github/workflows/test.yml）では、落ちたテストの報告を成果物に残す。手元はこれまでどおり list だけ
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  globalSetup: './e2e/global-setup.ts',
  use: {
    deviceScaleFactor: 1,
    locale: 'ja-JP',
    // 落ちたテストだけ、スクリーンショットと trace を残す（Actions だけ。手元のメモリーを食わないため）
    screenshot: process.env.CI ? 'only-on-failure' : 'off',
    trace: process.env.CI ? 'retain-on-failure' : 'off',
  },
  projects: [
    { name: 'home', testIgnore: /(upload|pages|accounts|account-page|api-v1|mcp|google|login-flow|post|private|own-nav|passkey|shots-t020|migration|frame-escape|motion|remix-scroll|wall-size|preview-dpr|frame-storage|frame-document|thumb-capture|nav-refresh|soon|live|want)\.spec\.ts/, use: { baseURL: BASE_URL } },
    { name: 'upload', testMatch: /upload\.spec\.ts/, use: { baseURL: UPLOAD_URL } },
    { name: 'pages', testMatch: /pages\.spec\.ts/, use: { baseURL: PAGES_URL } },
    // 枠の移動を止めるのはブラウザなので、全部のブラウザで確かめる（docs/tasks/T022.md「1」）
    { name: 'escape-chromium', testMatch: /frame-escape\.spec\.ts/, use: { baseURL: PAGES_URL, browserName: 'chromium' } },
    { name: 'escape-webkit', testMatch: /frame-escape\.spec\.ts/, use: { baseURL: PAGES_URL, browserName: 'webkit' } },
    { name: 'escape-firefox', testMatch: /frame-escape\.spec\.ts/, use: { baseURL: PAGES_URL, browserName: 'firefox' } },
    // 文書の作品の「画像を付ける」（DOC002）。枠から撮る、画像だけを足す口、公開に回す。人と作品は HTTP だけで作るので pages で流す
    { name: 'thumb-capture-chromium', testMatch: /thumb-capture\.spec\.ts/, use: { baseURL: PAGES_URL, browserName: 'chromium' } },
    { name: 'thumb-capture-firefox', testMatch: /thumb-capture\.spec\.ts/, use: { baseURL: PAGES_URL, browserName: 'firefox' } },
    { name: 'thumb-capture-webkit', testMatch: /thumb-capture\.spec\.ts/, use: { baseURL: PAGES_URL, browserName: 'webkit' } },
    // 文書の作品の枠（DOC001）。守りが今の枠と同じであることを、SEC001 の形で全部のブラウザで確かめる。
    // WebKit を theme-press-webkit のすぐ前に置く。時間を測る試験が、shard の中で最初に WebKit を起こす試験にならないように
    { name: 'document-chromium', testMatch: /frame-document\.spec\.ts/, use: { baseURL: PAGES_URL, browserName: 'chromium' } },
    { name: 'document-firefox', testMatch: /frame-document\.spec\.ts/, use: { baseURL: PAGES_URL, browserName: 'firefox' } },
    { name: 'document-webkit', testMatch: /frame-document\.spec\.ts/, use: { baseURL: PAGES_URL, browserName: 'webkit' } },
    // 作品のページのタブと「この作品について」（WS003）。Chromium は pages で流れる
    { name: 'work-repo-webkit', testMatch: /work-repo\.pages\.spec\.ts/, use: { baseURL: PAGES_URL, browserName: 'webkit' } },
    { name: 'work-repo-firefox', testMatch: /work-repo\.pages\.spec\.ts/, use: { baseURL: PAGES_URL, browserName: 'firefox' } },
    // 作品のページのファイルの木と本文（WS003）。Chromium は pages で流れる
    { name: 'work-files-webkit', testMatch: /work-files\.pages\.spec\.ts/, use: { baseURL: PAGES_URL, browserName: 'webkit' } },
    { name: 'work-files-firefox', testMatch: /work-files\.pages\.spec\.ts/, use: { baseURL: PAGES_URL, browserName: 'firefox' } },
    // 版のタブ（WS004）：一覧、違い、2つの版の枠、戻す。人と作品は HTTP だけで作る。Chromium は pages で流れる
    { name: 'work-versions-webkit', testMatch: /work-versions\.pages\.spec\.ts/, use: { baseURL: PAGES_URL, browserName: 'webkit' } },
    { name: 'work-versions-firefox', testMatch: /work-versions\.pages\.spec\.ts/, use: { baseURL: PAGES_URL, browserName: 'firefox' } },
    // ヘッダーのスイッチを押した瞬間に色が変わる（docs/tasks/T035.md「11/11 9:10 の CTO の答え」の1）。Chromium は pages で流れる
    { name: 'theme-press-webkit', testMatch: /theme-press\.pages\.spec\.ts/, use: { baseURL: PAGES_URL, browserName: 'webkit' } },
    // 「動きを減らす」の扱いと WebGL の知らせ（docs/tasks/FIX-motion.md「3」）
    { name: 'motion-chromium', testMatch: /motion\.spec\.ts/, use: { baseURL: PAGES_URL, browserName: 'chromium' } },
    { name: 'motion-webkit', testMatch: /motion\.spec\.ts/, use: { baseURL: PAGES_URL, browserName: 'webkit' } },
    // 全画面の住所（WALL001）。Plash は WebKit、Lively は Chromium で開くので、両方で、FHD と 4K の大きさで確かめる
    { name: 'wall-chromium', testMatch: /wall-size\.spec\.ts/, use: { baseURL: PAGES_URL, browserName: 'chromium' } },
    { name: 'wall-webkit', testMatch: /wall-size\.spec\.ts/, use: { baseURL: PAGES_URL, browserName: 'webkit' } },
    // 「リミックス」が枠に重ならない（docs/tasks/FIX-remix-button.md）
    { name: 'remix-scroll-chromium', testMatch: /remix-scroll\.spec\.ts/, use: { baseURL: PAGES_URL, browserName: 'chromium' } },
    { name: 'remix-scroll-webkit', testMatch: /remix-scroll\.spec\.ts/, use: { baseURL: PAGES_URL, browserName: 'webkit' } },
    // プレビューの枠に見えている細かさを伝える（PREVIEW-DPR）。devicePixelRatio の置き換えと、src のない枠の load の扱いはブラウザごとに確かめる
    { name: 'preview-dpr-chromium', testMatch: /preview-dpr\.spec\.ts/, use: { baseURL: PAGES_URL, browserName: 'chromium' } },
    { name: 'preview-dpr-webkit', testMatch: /preview-dpr\.spec\.ts/, use: { baseURL: PAGES_URL, browserName: 'webkit' } },
    { name: 'preview-dpr-firefox', testMatch: /preview-dpr\.spec\.ts/, use: { baseURL: PAGES_URL, browserName: 'firefox' } },
    // 枠の中のメモリだけの localStorage と sessionStorage（FRAME001）。本物の storage が投げるのはブラウザなので、全部のブラウザで確かめる
    { name: 'frame-storage-chromium', testMatch: /frame-storage\.spec\.ts/, use: { baseURL: PAGES_URL, browserName: 'chromium' } },
    { name: 'frame-storage-webkit', testMatch: /frame-storage\.spec\.ts/, use: { baseURL: PAGES_URL, browserName: 'webkit' } },
    { name: 'frame-storage-firefox', testMatch: /frame-storage\.spec\.ts/, use: { baseURL: PAGES_URL, browserName: 'firefox' } },
    // 画面に戻ったときに「自分の作品」を読み直す（FIX-nav-refresh）。visibilitychange、focus、時計の進め方はブラウザごとに確かめる。人と作品は HTTP だけで作るので pages で流す
    { name: 'nav-refresh-chromium', testMatch: /nav-refresh\.spec\.ts/, use: { baseURL: PAGES_URL, browserName: 'chromium' } },
    { name: 'nav-refresh-webkit', testMatch: /nav-refresh\.spec\.ts/, use: { baseURL: PAGES_URL, browserName: 'webkit' } },
    { name: 'nav-refresh-firefox', testMatch: /nav-refresh\.spec\.ts/, use: { baseURL: PAGES_URL, browserName: 'firefox' } },
    // 順に走らせる。テストが wrangler d1 execute で同じ D1 のファイルを開くので、並行にサーバーへ要求を出すと、
    // 手元の D1 が「Failed to get session commit token」で 500 を返すことがある
    // workers: 1 は、ファイルをまたいでも同時に走らせないため（1つの D1 を3つのファイルで使う）
    { name: 'accounts', testMatch: /(accounts|account-page|api-v1|mcp|google|login-flow|post|private|own-nav)\.spec\.ts/, fullyParallel: false, workers: 1, use: { baseURL: ACCOUNTS_URL } },
    { name: 'migration', testMatch: /migration\.spec\.ts/, fullyParallel: false, workers: 1, use: { baseURL: MIGRATION_URL } },
    // 準備中と、運営だけが入れる新しいサイト（SOON001）。1つの D1 を使い、回数の制限も数えるので、順に走らせる
    { name: 'soon', testMatch: /(soon|want)\.spec\.ts/, fullyParallel: false, workers: 1, use: { baseURL: SOON_URL, browserName: 'chromium' } },
    // 全員に出す形（live。DESIGN002）：入口（LP）、新しい登録、ログインした人のハブ。1つの D1 を使うので、順に走らせる
    { name: 'live', testMatch: /live\.spec\.ts/, fullyParallel: false, workers: 1, use: { baseURL: LIVE_URL, browserName: 'chromium' } },
    { name: 'passkey', testMatch: /(passkey|shots-t020)\.spec\.ts/, fullyParallel: false, workers: 1, use: { baseURL: PASSKEY_URL, browserName: 'chromium' } },
  ],
  webServer: {
    command: 'npm run build && node scripts/test-server.mjs',
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      LD_PERSIST_DIR: PERSIST_DIR,
      LD_TEST_UPLOAD_PERSIST_DIR: UPLOAD_PERSIST_DIR,
      LD_TEST_PAGES_PERSIST_DIR: PAGES_PERSIST_DIR,
      LD_TEST_ACCOUNTS_PERSIST_DIR: ACCOUNTS_PERSIST_DIR,
      LD_TEST_MIGRATION_PERSIST_DIR: MIGRATION_PERSIST_DIR,
      LD_TEST_PASSKEY_PERSIST_DIR: PASSKEY_PERSIST_DIR,
      LD_TEST_SOON_PERSIST_DIR: SOON_PERSIST_DIR,
      LD_TEST_SOON_PORT: String(SOON_PORT),
      LD_TEST_LIVE_PERSIST_DIR: LIVE_PERSIST_DIR,
      LD_TEST_LIVE_PORT: String(LIVE_PORT),
      LD_TEST_PORT: String(PORT),
      LD_TEST_UPLOAD_PORT: String(UPLOAD_PORT),
      LD_TEST_PAGES_PORT: String(PAGES_PORT),
      LD_TEST_ACCOUNTS_PORT: String(ACCOUNTS_PORT),
      LD_TEST_MIGRATION_PORT: String(MIGRATION_PORT),
      LD_TEST_PASSKEY_PORT: String(PASSKEY_PORT),
      LD_TEST_GITHUB_PORT: String(GITHUB_PORT),
      LD_TEST_GOOGLE_PORT: String(GOOGLE_PORT),
      ADMIN_TOKEN: process.env.LD_TEST_ADMIN_TOKEN,
    },
  },
});
