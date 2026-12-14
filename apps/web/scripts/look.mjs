// 新しいサイトの見た目を、手元で見るためのサーバー（DESIGN001、DESIGN002）。npm run look -w @ludion/web
// ビルド（npm run look が先に流す）の写しを2つ、使い捨ての D1 で動かす。本番にも、開発用の .wrangler/state にも触らない。
//   http://127.0.0.1:4300/  準備中のページ（SITE_MODE が "soon"）
//   http://127.0.0.1:4301/  入口（LP）とハブ（SITE_MODE が "live"）。「ログイン」→「GitHub でログイン」で、見本の人として入り、ハブが見える
// 値は、サーバーを起こすときの --var でだけ渡す。wrangler.jsonc も .dev.vars も書き換えない。
// 写しには .dev.vars を置かない（秘密の値を持たせない）。4301 のログインは、手元の偽の GitHub（scripts/fake-github.mjs。127.0.0.1:4310）へ行く。
// 本物の GitHub にも、本番にも、つながない。見るだけの物。止めるのは Ctrl+C。
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const webDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const bin = (path) => join(webDir, '../../node_modules', path);
const FAKE_GITHUB_PORT = '4310';
const FAKE_GITHUB = `http://localhost:${FAKE_GITHUB_PORT}`;
const LOOKS = [
  { name: 'soon', port: '4300', vars: ['SITE_MODE:soon'], label: '準備中のページ' },
  {
    name: 'live',
    port: '4301',
    // 偽の GitHub へ行くための値。どれも手元だけの見本で、秘密ではない
    vars: ['SITE_MODE:live', 'GITHUB_CLIENT_ID:look-client', 'GITHUB_CLIENT_SECRET:look-secret', `GITHUB_WEB_URL:${FAKE_GITHUB}`, `GITHUB_API_URL:${FAKE_GITHUB}`, 'RATE_KEY_SECRET:look-rate-key'],
    label: '入口（LP）。「ログイン」→「GitHub でログイン」で、ハブ',
  },
];

const fakeGitHub = spawn(process.execPath, [join(webDir, 'scripts/fake-github.mjs')], { cwd: webDir, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, LD_TEST_GITHUB_PORT: FAKE_GITHUB_PORT } });

const servers = [fakeGitHub, ...LOOKS.map(({ name, port, vars }) => {
  const build = join(webDir, `dist/ludion_web_look_${name}`);
  const state = join(webDir, `.wrangler/look-state-${name}`);
  rmSync(build, { recursive: true, force: true });
  rmSync(state, { recursive: true, force: true });
  cpSync(join(webDir, 'dist/ludion_web'), build, { recursive: true });
  rmSync(join(build, '.dev.vars'), { force: true });
  // routes があると、wrangler dev は Worker に見せる URL を本番の名前に書き換える。写しからは外す
  const config = join(build, 'wrangler.json');
  const { routes: _routes, ...rest } = JSON.parse(readFileSync(config, 'utf8'));
  writeFileSync(config, JSON.stringify(rest));
  execFileSync(process.execPath, [join(webDir, 'scripts/migrate.mjs')], { cwd: webDir, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, LD_PERSIST_DIR: state } });
  return spawn(
    process.execPath,
    [bin('wrangler/bin/wrangler.js'), 'dev', '-c', config, '--ip', '127.0.0.1', '--port', port, '--local-upstream', `127.0.0.1:${port}`, '--upstream-protocol', 'http', '--persist-to', state, '--inspector-port', '0', '--show-interactive-dev-session=false', ...vars.flatMap((pair) => ['--var', pair])],
    { cwd: webDir, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, CI: '1' } },
  );
})];

console.log('\n見る所（止めるのは Ctrl+C）：');
for (const { port, label } of LOOKS) console.log(`  http://127.0.0.1:${port}/  ${label}`);

// Windows の kill は wrangler だけを止め、その下の workerd が番号を持ったまま残る。下の物ごと止める
const stop = () =>
  servers.forEach((server) => {
    if (server.exitCode !== null || server.pid === undefined) return;
    if (process.platform !== 'win32') return void server.kill();
    try {
      execFileSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' });
    } catch {
      // もう止まっている
    }
  });
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
process.on('exit', stop);
servers.forEach((server) =>
  server.on('exit', (code) => {
    stop();
    process.exit(code ?? 0);
  }),
);
