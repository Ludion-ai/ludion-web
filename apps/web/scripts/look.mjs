// 新しいサイトの見た目を、手元で見るためのサーバー（DESIGN001）。npm run look -w @ludion/web
// ビルド（npm run look が先に流す）の写しを3つ、使い捨ての D1 で動かす。本番にも、開発用の .wrangler/state にも触らない。
//   http://127.0.0.1:4300/  準備中のページ（SITE_MODE が "soon"）
//   http://127.0.0.1:4301/  LP。1段目は案 A（SITE_MODE が "live"）
//   http://127.0.0.1:4302/  LP。1段目は案 B（同じ "live" で、LANDING_HERO が "b"）
// 値は、サーバーを起こすときの --var でだけ渡す。wrangler.jsonc も .dev.vars も書き換えない。
// 写しには .dev.vars を置かない（秘密の値を持たせない）ので、ログインは 503 になる。見るだけの物。止めるのは Ctrl+C。
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const webDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const bin = (path) => join(webDir, '../../node_modules', path);
const LOOKS = [
  { name: 'soon', port: '4300', vars: ['SITE_MODE:soon'], label: '準備中のページ' },
  { name: 'a', port: '4301', vars: ['SITE_MODE:live'], label: 'LP（案 A：言葉が主役）' },
  { name: 'b', port: '4302', vars: ['SITE_MODE:live', 'LANDING_HERO:b'], label: 'LP（案 B：物が主役）' },
];

const servers = LOOKS.map(({ name, port, vars }) => {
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
});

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
