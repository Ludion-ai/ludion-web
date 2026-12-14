// DESIGN003 のテスト（third.live.spec.ts、third-glass.live.spec.ts）で共通のもの。live のサーバーに向ける。

import { expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { randomBytes, randomInt } from 'node:crypto';
import { join } from 'node:path';
import { SOON_PEOPLE } from '../scripts/soon-fixture.mjs';
import { loginAs } from './soon-helpers';
import { Visitor, ownOrigin } from './visitor';

const WEB = join(import.meta.dirname, '..');
const WRANGLER = join(WEB, '../../node_modules/wrangler/bin/wrangler.js');

export const quote = (text: string) => `'${text.replace(/'/g, "''")}'`;

/** live のサーバーの D1 を直に読む。 */
export function d1<T = Record<string, unknown>>(sql: string): T[] {
  const out = execFileSync(process.execPath, [WRANGLER, 'd1', 'execute', 'ludion-app', '--local', '--persist-to', process.env.LD_TEST_LIVE_PERSIST_DIR!, '--json', '--command', sql], {
    cwd: WEB,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  return (JSON.parse(out) as { results: T[] }[])[0].results;
}

export const mark = (label: string) => `${label}-${randomBytes(6).toString('hex')}`;
const uniqueIp = () => `${randomInt(1, 224)}.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;
export const today = () => new Date().toISOString().slice(0, 10);

export async function visitorOf(person: keyof typeof SOON_PEOPLE) {
  const visitor = new Visitor();
  expect((await loginAs(visitor, SOON_PEOPLE[person].login)).status).toBe(302);
  return visitor;
}

/** 欲しい物を送る。IP は毎回変える（回数の制限に当たらないように）。 */
export const send = (visitor: Visitor, body: unknown) => visitor.fetch('/api/want', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: ownOrigin(), 'CF-Connecting-IP': uniqueIp() }, body: JSON.stringify(body) });
export const ownWants = async (visitor: Visitor) => ((await (await visitor.fetch('/api/account/wants')).json()) as { wants: { id: string; want: string }[] }).wants;
export const cancel = (visitor: Visitor, id: string) => visitor.fetch(`/api/account/wants/${id}`, { method: 'DELETE', headers: { Origin: ownOrigin() } });

/** その人の頼んだ物を、全部取り消す（テストの前と後の片付け）。 */
export async function clear(visitor: Visitor) {
  for (const { id } of await ownWants(visitor)) expect((await cancel(visitor, id)).status).toBe(204);
}

/** 会員が1つ頼み、その番号を返す。 */
export async function ask(visitor: Visitor, body: { want: string } & Record<string, unknown>) {
  expect((await send(visitor, body)).status).toBe(201);
  return (await ownWants(visitor)).find((item) => item.want === body.want)!.id;
}

/** 自分の1件を読む口。 */
export async function detail(visitor: Visitor, id: string) {
  const response = await visitor.fetch(`/api/account/wants/${id}`);
  return { response, want: response.status === 200 ? ((await response.json()) as { want: Record<string, unknown> }).want : null };
}

/** 運営の返事を置く口。 */
export const reply = (visitor: Visitor, id: string, text: unknown, origin: string | null = ownOrigin()) => visitor.post(`/api/review/wants/${id}/reply`, { reply: text }, origin);
