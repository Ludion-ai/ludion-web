// DESIGN004：中に入った後のページの形（作業の形）と、作られた物の1件の中身（立体の形、基板の図、部品の一覧）。
// live（新しいサイトを全員に出す形）のサーバーで流す。

import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SOON_PEOPLE } from '../scripts/soon-fixture.mjs';
import { copy } from '../src/copy';
import { PART_KINDS, groupParts, type MadeData } from '../src/lib/madeData';
import { eventsOf } from '../src/lib/events';
import type { OwnWant } from '../src/lib/want';
import { MADE, MADE_SLUGS } from '../src/made';
import { MADE_FACTS } from '../src/made.data';
import { checkScreen, readCls, scrollThrough, watchCls, WIDTHS } from './design-landing';
import { keepLocal, signInAs } from './soon-helpers';
import { ask, clear, d1, quote, reply, today, visitorOf } from './third-helpers';

const text = copy.site.made;
const madeFile = (name: string) => fileURLToPath(new URL(`../public/site/made/${name}`, import.meta.url));
const dataOf = (slug: string) => JSON.parse(readFileSync(madeFile(`${slug}.json`), 'utf8')) as MadeData;

/** glb の頭の JSON（形の名前と、材料の名前）。 */
function shapeJson(slug: string): { text: string; names: string[] } {
  const bytes = readFileSync(madeFile(`${slug}.glb`));
  expect(bytes.toString('latin1', 0, 4)).toBe('glTF');
  const json = bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12));
  return { text: json, names: (JSON.parse(json) as { nodes: { name: string }[] }).nodes.map((node) => node.name) };
}

const shapeReady = async (page: Page) => expect(page.locator('[data-shape="ready"]')).toBeVisible({ timeout: 30_000 });
const canvas = (page: Page) => page.locator('[data-shape] canvas');
const turnOf = async (page: Page) => Number(await canvas(page).getAttribute('data-turn'));

/** 先に解放用の待ち合わせを作り、実際に形を取りに来てから読み込み中の画面を検査する。 */
async function openWhileLoading(page: Page, slug: string) {
  const path = `**/site/made/${slug}.glb`;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(path, async (route) => {
    await gate;
    await route.continue();
  });
  await Promise.all([page.waitForRequest(path), page.goto(`/made/${slug}`)]);
  return release;
}

test.beforeEach(async ({ page }) => {
  await keepLocal(page);
});

test.describe('作られた物の中身：設計の出力と同じ', () => {
  for (const slug of MADE_SLUGS) {
    test(`${slug}：部品の一覧、基板の図、形のファイルが、互いに合う。載せない物が入っていない`, () => {
      const data = dataOf(slug);
      const facts = MADE_FACTS[slug];
      expect(Object.keys(data).sort()).toEqual(['board', 'draw', 'parts', 'slug', 'view']);
      expect(data.slug).toBe(slug);
      expect(data.board).toEqual(facts.board);
      expect(data.parts).toHaveLength(facts.parts);
      expect(groupParts(data.parts)).toHaveLength(facts.groups);
      // 部品に持たせるのは、記号、種類、値、箱だけ（メーカーの名前、型番、値段の入る場所がない）
      for (const part of data.parts) {
        expect(Object.keys(part).sort()).toEqual(['box', 'kind', 'ref', 'value']);
        expect(PART_KINDS).toContain(part.kind);
        expect(part.ref).toMatch(/^[A-Z]+\d+$/);
        expect(part.value).toMatch(/^$|^[\d.]+ (Ω|kΩ|MΩ|pF|nF|µF|V)$/);
        // 箱は、基板の外形の近くにある（口は、基板の端から少し張り出す）
        const [x, y, w, h] = part.box;
        expect(x).toBeGreaterThanOrEqual(data.view[0] - 3);
        expect(y).toBeGreaterThanOrEqual(data.view[1] - 3);
        expect(x + w).toBeLessThanOrEqual(data.view[0] + data.view[2] + 3);
        expect(y + h).toBeLessThanOrEqual(data.view[1] + data.view[3] + 3);
      }
      expect(new Set(data.parts.map((part) => part.ref)).size).toBe(data.parts.length);
      // 基板の図：外形の箱が、大きさと合う。銅の道、部品を付ける所、白い字、穴がある
      expect(data.view.slice(2)).toEqual([facts.board.w, facts.board.h]);
      expect(Object.keys(data.draw).sort()).toEqual(['holes', 'outline', 'pads', 'silk', 'traces']);
      expect(data.draw.pads.length).toBeGreaterThan(100);
      expect(data.draw.traces.length).toBeGreaterThan(0);
      expect(data.draw.silk.length).toBeGreaterThan(0);
      expect(data.draw.holes.length).toBeGreaterThan(0);
      // 形：箱、ふた、基板と、一覧の部品の全部が、名前で入っている。道具の中の覚え書き（extras）は外してある
      const shape = shapeJson(slug);
      for (const name of ['base', 'lid', 'board']) expect(shape.names).toContain(name);
      for (const part of data.parts) expect(shape.names.some((name) => name === `part:${part.ref}` || name.startsWith(`part:${part.ref} `))).toBe(true);
      expect(shape.names.filter((name) => name.startsWith('part:')).every((name) => data.parts.some((part) => name === `part:${part.ref}` || name.startsWith(`part:${part.ref} `)))).toBe(true);
      expect(shape.names.some((name) => /^(keycap|knob):/.test(name))).toBe(facts.caps);
      expect(shape.text).not.toContain('"extras"');
      // 値段、型番、メーカー、作る所の名前が、どのファイルにもない
      for (const body of [JSON.stringify(data), shape.text]) expect(body).not.toMatch(/mpn|manufacturer|price|yen|quote|JLC|supplier|lcsc/i);
    });
  }

  // 4つの立体を同じタブに続けて読み込まず、各設計の出力を独立して検査する。
  for (const slug of MADE_SLUGS) {
    test(`${slug}：大きさと部品の数が、出力と同じ。値段、型番は出ない`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      const data = dataOf(slug);
      const groups = groupParts(data.parts);
      await page.goto(`/made/${slug}`, { waitUntil: 'networkidle' });
      const size = page.locator('[data-made-size]');
      await expect(size).toContainText(`${data.board.w} × ${data.board.h} mm`);
      await expect(size).toContainText(`${data.board.t} mm`);
      await expect(size).toContainText(text.size.layerCount(data.board.layers));
      const rows = page.locator('[data-part-group]');
      await expect(rows).toHaveCount(groups.length);
      await expect(page.locator('[data-made-parts] h2')).toContainText(text.parts.count(data.parts.length));
      for (const [index, group] of groups.entries()) {
        await expect(rows.nth(index)).toContainText(text.parts.kinds[group.kind]);
        await expect(rows.nth(index)).toContainText(text.parts.count(group.refs.length));
        if (group.value) await expect(rows.nth(index)).toContainText(group.value);
      }
      const shown = await page.locator('main').innerText();
      expect(shown).not.toMatch(/[¥￥$]|円|税|注文|在庫/);
      const html = await (await page.request.get(`/made/${slug}`)).text();
      expect(html).not.toMatch(/mpn|manufacturer|JLC/i);
    });
  }
});

async function checkOpenAndReset(page: Page, start: number) {
  // 開く：つまみを、キーボードで
  await page.locator('[data-shape-open]').focus();
  await page.keyboard.press('End');
  await expect(canvas(page)).toHaveAttribute('data-open', '1.00');
  // 元に戻す
  await page.locator('[data-shape-reset]').click();
  await expect(canvas(page)).toHaveAttribute('data-open', '0.00');
  expect(await turnOf(page)).toBe(start);
  await expect(canvas(page)).toHaveAttribute('data-zoom', '1.00');
}

test.describe('立体の形', () => {
  for (const slug of MADE_SLUGS) {
    test(`${slug}：形が出る。キーボードで回し、寄って、開いて、元に戻せる`, async ({ page }) => {
      // GitHub Actions の描画はソフトウェアで、1つの形に 15〜33 秒かかる（12/14）。時間の上限だけを延ばす（確かめる物は同じ）
      test.slow();
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`/made/${slug}`);
      await shapeReady(page);
      await page.waitForTimeout(1200);
      // 絵が、ただの地の色ではない（形が描かれている）。WebGL の絵は、画面に出した後は読めないので、描かせて、同じコマの中で読む
      const colours = await page.evaluate(
        () =>
          new Promise<number>((resolve) => {
            const element = document.querySelector<HTMLCanvasElement>('[data-shape] canvas')!;
            document.querySelector<HTMLButtonElement>('[data-shape-reset]')!.click();
            requestAnimationFrame(() => {
              const copyCanvas = document.createElement('canvas');
              copyCanvas.width = 64;
              copyCanvas.height = 44;
              const context = copyCanvas.getContext('2d')!;
              context.drawImage(element, 0, 0, 64, 44);
              const pixels = context.getImageData(0, 0, 64, 44).data;
              const seen = new Set<string>();
              for (let index = 0; index < pixels.length; index += 4) seen.add(`${pixels[index] >> 4},${pixels[index + 1] >> 4},${pixels[index + 2] >> 4},${pixels[index + 3] >> 6}`);
              resolve(seen.size);
            });
          }),
      );
      expect(colours, '描かれた色の数').toBeGreaterThan(8);

      // キーボード：ボタンへ行って、押す
      const start = await turnOf(page);
      await page.locator('[data-shape-right]').focus();
      await page.keyboard.press('Enter');
      await expect.poll(() => turnOf(page)).toBe(start + 30);
      await page.locator('[data-shape-left]').focus();
      await page.keyboard.press('Space');
      await expect.poll(() => turnOf(page)).toBe(start);
      await page.locator('[data-shape-nearer]').click();
      await expect(canvas(page)).toHaveAttribute('data-zoom', '0.80');

      await checkOpenAndReset(page, start);
    });

    // 連続してフレームを描くマウス操作は、キーボード操作から独立して検査する。
    test(`${slug}：寄った状態でマウスで回せる。回転後も開閉とリセットが効く`, async ({ page }) => {
      test.slow();
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`/made/${slug}`);
      await shapeReady(page);
      const start = await turnOf(page);
      await page.locator('[data-shape-nearer]').click();
      await expect(canvas(page)).toHaveAttribute('data-zoom', '0.80');
      // マウス：絵の上を横に引く
      const box = (await canvas(page).boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2, { steps: 6 });
      await page.mouse.up();
      await expect.poll(() => turnOf(page)).not.toBe(start);

      await checkOpenAndReset(page, start);
    });
  }

  test('指：横に引くと回る。縦に引いても回らない（ページのスクロールに渡す）', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    await keepLocal(page);
    await page.goto('/made/lamp');
    await shapeReady(page);
    expect(await canvas(page).evaluate((element) => getComputedStyle(element).touchAction)).toBe('pan-y');
    const start = await turnOf(page);
    const drag = (dx: number, dy: number) =>
      canvas(page).evaluate(
        (element, [x, y]) => {
          const rect = element.getBoundingClientRect();
          const at = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
          const fire = (type: string, px: number, py: number) => element.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: px, clientY: py, bubbles: true }));
          fire('pointerdown', at.x, at.y);
          for (let step = 1; step <= 5; step += 1) fire('pointermove', at.x + (x * step) / 5, at.y + (y * step) / 5);
          fire('pointerup', at.x + x, at.y + y);
        },
        [dx, dy],
      );
    // 向きは、次に描いたときに書かれる。2コマ待ってから読む
    const drawn = () => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await drag(0, 120);
    await drawn();
    expect(await turnOf(page)).toBe(start);
    await drag(120, 0);
    await expect.poll(() => turnOf(page)).not.toBe(start);
    await context.close();
  });

  test('読みこむ前と、描けない端末：同じ場所に、設計の絵が出る。ボタンは押せない形。基板と部品は見られる', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    // 読みこむ前：形のファイルを止めておく
    const release = await openWhileLoading(page, 'keypad-4');
    await expect(page.locator('[data-shape="loading"]')).toBeVisible();
    await expect(page.locator('[data-made-cover] img')).toBeVisible();
    await expect(page.locator('[data-shape-open]')).toBeDisabled();
    // 下に見えている絵は、今の設計の立体を撮った絵（DESIGN005。StudioImage）。実物の写真ではないと断る
    await expect(page.locator('[data-shape] [role="status"]')).toHaveText(`${text.shape.loading} ${copy.site.landing.made.note}`);
    const before = (await page.locator('[data-shape]').boundingBox())!;
    release();
    await shapeReady(page);
    await expect(page.locator('[data-made-cover]')).toBeHidden();
    const after = (await page.locator('[data-shape]').boundingBox())!;
    expect(after.height).toBe(before.height);

    // 描けない端末：WebGL を作れない
    await page.unroute('**/site/made/keypad-4.glb');
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
        return /webgl/.test(kind) ? null : (original as (...all: unknown[]) => unknown).call(this, kind, ...rest);
      } as typeof original;
    });
    await page.goto('/made/keypad-4');
    await expect(page.locator('[data-shape="failed"]')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('[data-made-cover] img')).toBeVisible();
    await expect(page.locator('[data-shape] [role="status"]')).toHaveText(`${text.shape.failed} ${copy.site.landing.made.note}`);
    await expect(page.locator('[data-shape-left]')).toBeDisabled();
    await expect(page.locator('[data-part-group]').first()).toBeVisible();
    await page.locator('#made-tab-board').click();
    await expect(page.locator('[data-board]')).toBeVisible();
  });

  test('動きを減らす設定：最初の回りこみがなく、開くと、すぐにその形になる', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    await keepLocal(page);
    await page.goto('/made/keypad-4');
    await shapeReady(page);
    await expect(canvas(page)).toHaveAttribute('data-intro', 'none');
    // 出た直後と、少し後で、同じ絵（動いていない）
    const first = await canvas(page).screenshot();
    await page.waitForTimeout(700);
    expect((await canvas(page).screenshot()).equals(first)).toBe(true);
    // 開く：1回の描画で、開ききる
    await page.locator('[data-shape-open]').fill('100');
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await expect(canvas(page)).toHaveAttribute('data-open', '1.00');
    await context.close();

    // ふつうの設定では、出た直後は回りこんでいる（確かめる側の確かめ）
    const moving = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const other = await moving.newPage();
    await keepLocal(other);
    await other.goto('/made/keypad-4');
    await shapeReady(other);
    await expect(canvas(other)).toHaveAttribute('data-intro', 'played');
    await moving.close();
  });

  test('形の仕組みとファイルは、1件のページで形を見るときにだけ読む（入口、ハブ、一覧、基板から開いたときは読まない）', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const seen = async (path: string, wait?: () => Promise<unknown>) => {
      const urls: string[] = [];
      const note = (request: { url: () => string }) => urls.push(new URL(request.url()).pathname);
      page.on('request', note);
      await page.goto(path, { waitUntil: 'networkidle' });
      await wait?.();
      page.off('request', note);
      return urls;
    };
    const landing = await seen('/');
    const list = await seen('/made');
    const board = await seen('/made/keypad-4#board', () => expect(page.locator('[data-board]')).toBeVisible());
    const item = await seen('/made/keypad-4', () => shapeReady(page));
    await signInAs(page, SOON_PEOPLE.member.login);
    const hub = await seen('/home');
    const scripts = (urls: string[]) => urls.filter((url) => url.endsWith('.js'));
    // 形を見たときにだけ増える台本（three と、形を描く所）
    const lazy = scripts(item).filter((url) => !scripts(list).includes(url));
    expect(lazy.length).toBeGreaterThan(0);
    console.log(`D4-LAZY ${lazy.join(' ')}`);
    for (const [name, urls] of Object.entries({ landing, list, hub, board })) {
      expect(urls.filter((url) => lazy.includes(url)), `${name} で読んだ、形の台本`).toEqual([]);
      expect(urls.filter((url) => url.endsWith('.glb')), `${name} で読んだ、形のファイル`).toEqual([]);
    }
    expect(item.filter((url) => url.endsWith('.glb'))).toEqual(['/site/made/keypad-4.glb']);
    // 部品の一覧（json）も、1件のページでだけ読む
    for (const urls of [landing, list, hub]) expect(urls.filter((url) => url.startsWith('/site/made/'))).toEqual([]);
    // 外へはつながない
    for (const urls of [item, board]) expect(urls.every((url) => url.startsWith('/'))).toBe(true);
  });
});

test.describe('部品を選ぶ：一覧、形、基板の図がつながる', () => {
  test('一覧で選ぶと、形が開いて印が付き、基板の図にも印が付く。図の上の部品を押すと、その行が選ばれる', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const data = dataOf('keypad-4');
    const groups = groupParts(data.parts);
    const group = groups.find((one) => one.refs.length > 3)!;
    await page.goto('/made/keypad-4');
    await shapeReady(page);
    const row = page.locator(`[data-part-group="${group.key}"]`);
    await expect(row).toHaveAttribute('aria-pressed', 'false');
    await row.click();
    await expect(row).toHaveAttribute('aria-pressed', 'true');
    await expect(row.locator('[data-part-refs]')).toContainText(group.refs.join(' '));
    await expect(canvas(page)).toHaveAttribute('data-marked', String(group.refs.length));
    await expect(canvas(page)).toHaveAttribute('data-open', '1.00');

    // 基板の図へ。選んだまま、同じ部品に印
    await page.locator('#made-tab-board').click();
    await expect(page).toHaveURL(/#board$/);
    await expect(page.locator('[data-board-part][data-marked]')).toHaveCount(group.refs.length);
    // 図の上の、ほかの部品を押す
    const other = groups.find((one) => one.key !== group.key && one.refs.length === 1)!;
    await page.locator(`[data-board-part="${other.refs[0]}"]`).click();
    await expect(page.locator(`[data-part-group="${other.key}"]`)).toHaveAttribute('aria-pressed', 'true');
    await expect(row).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('[data-board-part][data-marked]')).toHaveCount(1);
    // 何もない所を押すと、選ぶのをやめる
    await page.locator('[data-board]').click({ position: { x: 4, y: 4 } });
    await expect(page.locator('[data-part-group][aria-pressed="true"]')).toHaveCount(0);

    // 絵を見ているときに選ぶと、図へ移る
    await page.locator('#made-tab-pictures').click();
    await expect(page.locator('[data-made-views] button')).toHaveCount(MADE.find((item) => item.slug === 'keypad-4')!.pictures.length);
    await expect(page.locator('[data-made-behind]')).toHaveText(text.behind);
    await row.click();
    await expect(page.locator('#made-tab-board')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('[data-board-part][data-marked]')).toHaveCount(group.refs.length);
  });

  test('見る物の切り替え：左右の矢印で移れる。絵は、1つの場所で切り替わる。絵を出した後に設計が変わっていない物には、断りを出さない', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/made/lamp');
    await shapeReady(page);
    await page.locator('#made-tab-shape').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('#made-tab-board')).toBeFocused();
    await expect(page.locator('#made-tab-board')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#made-panel')).toHaveAttribute('aria-labelledby', 'made-tab-board');
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('#made-tab-pictures')).toBeFocused();
    const lamp = MADE.find((item) => item.slug === 'lamp')!;
    const buttons = page.locator('[data-made-views] button');
    await expect(buttons).toHaveCount(lamp.pictures.length);
    for (const [index, picture] of lamp.pictures.entries()) {
      await buttons.nth(index).click();
      await expect(buttons.nth(index)).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator(`[data-made-picture="${picture.name}"] img`)).toHaveAttribute('alt', text.alt(text.items.lamp.name, text.views[picture.view]));
    }
    await page.keyboard.press('ArrowRight');
    await page.locator('#made-tab-pictures').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('#made-tab-shape')).toHaveAttribute('aria-selected', 'true');
    // 形は、作り直さずに残っている
    await expect(page.locator('[data-shape="ready"]')).toBeVisible();

    await page.goto('/made/keypad-knob#pictures');
    await expect(page.locator('[data-made-views]')).toBeVisible();
    await expect(page.locator('[data-made-behind]')).toHaveCount(0);
  });
});

test.describe('中のページの形（作業の形）', () => {
  let id = '';
  test.beforeAll(async () => {
    const member = await visitorOf('member');
    await clear(member);
    for (const want of ['机の端に付く、小さな明かり。', '植木の土が乾いたら、光って知らせる札。']) await ask(member, { want });
    id = await ask(member, { want: 'キーが4つの、左手用のキーボード。', why: '左手に置きたいから' });
    const operator = await visitorOf('operator');
    expect((await operator.post(`/api/review/wants/${id}/status`, { status: 'read' })).status).toBe(200);
  });
  test.afterAll(async () => {
    await clear(await visitorOf('member'));
  });

  for (const { width, height } of [
    { width: 390, height: 844 },
    { width: 1440, height: 900 },
  ]) {
    test(`幅${width}：最初の画面に中身が入っている。大きな題の帯がない`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await signInAs(page, SOON_PEOPLE.member.login);
      /** その物の上のはしが、最初の画面の中にある。whole なら、下のはしまで入っている。 */
      const inFirst = async (selector: string, whole = false) => {
        const box = (await page.locator(selector).first().boundingBox())!;
        expect(box, selector).not.toBeNull();
        expect(whole ? box.y + box.height : box.y + Math.min(box.height, 80), `${selector} が最初の画面に入る`).toBeLessThanOrEqual(height);
      };
      const shape = async () => {
        expect(await page.locator('[data-work]').count(), '作業の形').toBe(1);
        expect(await page.locator('[data-bands]').count(), '段の形ではない').toBe(0);
        expect(await page.locator('h1').evaluate((element) => parseFloat(getComputedStyle(element).fontSize))).toBeLessThanOrEqual(40);
        // ページは1枚の白い面（DESIGN005。地の色の面は、物を見る台だけ）
        expect(await page.locator('[data-soon]').evaluate((element) => getComputedStyle(element).backgroundColor)).toBe('rgb(255, 255, 255)');
      };

      await page.goto('/home', { waitUntil: 'networkidle' });
      await expect(page.locator('[data-want-item]')).toHaveCount(3);
      await shape();
      await inFirst('[data-hub-top] input, [data-hub-top] textarea', true);
      if (width >= 1024) {
        // PC では、書く欄、左の列の頼んだ物の3件、知らせの始まりが、1つの画面に入る（DESIGN005）
        await inFirst('[data-rail-wants] li >> nth=2', true);
        await inFirst('[data-event]', true);
      } else {
        // モバイルでは、書く欄の下に、頼んだ物の始まり
        await inFirst('[data-want-item]');
        await inFirst('[data-want-item] >> nth=1');
      }

      await page.goto('/requests', { waitUntil: 'networkidle' });
      await expect(page.locator('[data-want-item]')).toHaveCount(3);
      await shape();
      if (width >= 1024) {
        // PC では、一覧は左の列。ここには、いちばん新しい物の中身
        await inFirst('[data-rail-wants] li >> nth=2', true);
        await inFirst('[data-requests-pane] [data-request-steps]', true);
      } else {
        await inFirst('[role="tablist"]', true);
        await inFirst('[data-want-item]', true);
      }

      await page.goto(`/requests/${id}`, { waitUntil: 'networkidle' });
      await expect(page.locator('[data-request-steps] [aria-current="step"]')).toBeVisible();
      await shape();
      await inFirst('[data-request-title]', true);
      await inFirst('[data-request-steps]');
      // 返事の段は、運営が書いたときだけ（DESIGN006）。PC では、伝えた中身（右の列）の全部が最初の画面に入る
      await expect(page.locator('[data-request-reply]')).toHaveCount(0);
      if (width >= 1024) await inFirst('[data-request-info]', true);

      await page.goto('/made', { waitUntil: 'networkidle' });
      await shape();
      await inFirst('[data-made-card] img');
      if (width >= 1024) await inFirst('[data-made-card] >> nth=1 >> img');

      await page.goto('/made/keypad-4', { waitUntil: 'networkidle' });
      await shape();
      await inFirst('[role="tablist"]', true);
      await inFirst('[data-shape] canvas', true);
      if (width >= 1024) {
        await inFirst('[data-made-size]', true);
        await inFirst('[data-part-group]', true);
      }
    });
  }

  test('入口（LP）は、段の形（段ごとに1つ。大きな題。白い地）。中のページの形にしない', async ({ page }) => {
    // DESIGN005 で入口を作り直した（題は、599px 以下 40px、600px 以上 80px。SPEC.md 20）
    for (const [width, size] of [
      [1440, 80],
      [390, 40],
    ] as const) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/', { waitUntil: 'networkidle' });
      expect(await page.locator('[data-bands]').count()).toBe(1);
      expect(await page.locator('[data-work]').count()).toBe(0);
      await expect(page.locator('[data-soon]')).toHaveAttribute('data-shell', 'bands');
      expect(await page.locator('h1').evaluate((element) => parseFloat(getComputedStyle(element).fontSize)), `${width}`).toBe(size);
      expect(await page.locator('[data-soon]').evaluate((element) => getComputedStyle(element).backgroundColor)).toBe('rgb(255, 255, 255)');
    }
  });

  test('頼んだ物：進み具合で絞れる。出るのは、自分の物がある段だけ（モバイルの一覧。PC の一覧は左の列）', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signInAs(page, SOON_PEOPLE.member.login);
    await page.goto('/requests', { waitUntil: 'networkidle' });
    const status = copy.site.hub.wants.status;
    const tabs = page.locator('[role="tablist"] [role="tab"]');
    await expect(tabs).toHaveText([`${copy.site.requests.filter.all} 3`, `${status.received} 2`, `${status.read} 1`]);
    await expect(page.locator('[data-want-item]')).toHaveCount(3);
    await page.locator('#requests-tab-read').click();
    await expect(page.locator('[data-want-item]')).toHaveCount(1);
    await expect(page.locator('[data-want-item]')).toContainText('左手用のキーボード');
    await expect(page.locator('#requests-panel')).toHaveAttribute('aria-labelledby', 'requests-tab-read');
    await page.locator('#requests-tab-received').click();
    await expect(page.locator('[data-want-item]')).toHaveCount(2);
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('#requests-tab-all')).toBeFocused();
    await expect(page.locator('[data-want-item]')).toHaveCount(3);
  });

  for (const { width, height } of WIDTHS) {
    test(`幅${width}：作られた物の1件（形、基板、絵、部品を選んだ形）で、axe の serious と critical が 0、横へのはみ出しが 0、CLS が 0.1 未満（日本語と英語）`, async ({ page }) => {
      test.setTimeout(240_000);
      await page.setViewportSize({ width, height });
      await watchCls(page);
      for (const prefix of ['', '/en']) {
        for (const slug of ['keypad-4', 'lamp']) {
          await page.goto(`${prefix}/made/${slug}`, { waitUntil: 'networkidle' });
          await shapeReady(page);
          await page.evaluate(() => document.fonts.ready);
          await scrollThrough(page);
          const cls = await readCls(page);
          console.log(`D4-CLS width=${width} path=${prefix}/made/${slug} cls=${cls.toFixed(4)}`);
          expect(cls).toBeLessThan(0.1);
          await checkScreen(page, `${prefix}/made/${slug} 形 ${width}`);
          await page.locator('[data-part-group]').first().click();
          await checkScreen(page, `${prefix}/made/${slug} 形（部品を選んだ形） ${width}`);
          await page.locator('#made-tab-board').click();
          await expect(page.locator('[data-board]')).toBeVisible();
          await checkScreen(page, `${prefix}/made/${slug} 基板 ${width}`);
          await page.locator('#made-tab-pictures').click();
          await expect(page.locator('[data-made-views]')).toBeVisible();
          await checkScreen(page, `${prefix}/made/${slug} 絵 ${width}`);
        }
      }
    });
  }
});

// ---------------------------------------------------------------- PC とモバイル
test.describe('PC とモバイル（境は 1024px。HTML は同じで、形は CSS で替える）', () => {
  let ids: string[] = [];
  test.beforeAll(async () => {
    const member = await visitorOf('member');
    await clear(member);
    ids = [];
    for (const want of ['机の端に付く、小さな明かり。', '植木の土が乾いたら、光って知らせる札。']) ids.push(await ask(member, { want }));
  });
  test.afterAll(async () => {
    await clear(await visitorOf('member'));
  });

  const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const boxOf = async (page: Page, selector: string) => (await page.locator(selector).first().boundingBox())!;

  for (const { width, height, wide } of [
    { width: 390, height: 844, wide: false },
    { width: 820, height: 1180, wide: false },
    { width: 1023, height: 768, wide: false },
    { width: 1024, height: 768, wide: true },
    { width: 1280, height: 720, wide: true },
  ]) {
    test(`幅${width}：${wide ? 'PC の形（左に、高さいっぱいの列。行き先と頼んだ物の一覧。中身は右）' : 'モバイルの形（下に帯。1列）'}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await signInAs(page, SOON_PEOPLE.member.login);

      // ハブ
      const details: string[] = [];
      page.on('request', (request) => {
        const path = new URL(request.url()).pathname;
        if (/^\/api\/account\/wants\/[0-9a-f]{32}$/.test(path)) details.push(path);
      });
      await page.goto('/home', { waitUntil: 'networkidle' });
      await expect(page.locator('[data-want-item]')).toHaveCount(2);
      expect(await overflow(page), 'ハブ').toBeLessThanOrEqual(0);
      const work = await boxOf(page, '[data-work]');
      const top = await boxOf(page, '[data-hub-top]');
      if (wide) {
        // 列は左で、縦（高さいっぱい）。中身は、列に重ならない
        const rail = await boxOf(page, '[data-rail]');
        expect(rail.height).toBe(height);
        expect(rail.x).toBe(0);
        expect(work.x).toBeGreaterThanOrEqual(rail.x + rail.width);
        // 頼んだ物は、列の中に（新しい順）
        await expect(page.locator('[data-rail-wants] a')).toHaveText(['植木の土が乾いたら、光って知らせる札。', '机の端に付く、小さな明かり。']);
        await expect(page.locator('[data-wants]')).toBeHidden();
        // 伝えただけの人には、知らせを描かない（伝えた物は、列にある。DESIGN005）
        await expect(page.locator('[data-hub-feed]')).toHaveCount(0);
        // 作られた物は、ハブに並べない（DESIGN006。行き先の「作られた物」にある）
        await expect(page.locator('[data-hub] [data-made]')).toHaveCount(0);
      } else {
        // 帯は下で、横
        const dock = await boxOf(page, '[data-dock]');
        expect(dock.width).toBeGreaterThan(dock.height);
        expect(dock.y).toBeGreaterThan(height / 2);
        await expect(page.locator('[data-rail-wants]')).toBeHidden();
        // 1列：書く欄の下に、頼んだ物（横に送る板ではなく、線で分けた行。DESIGN005）。知らせは出さない
        const wants = await boxOf(page, '[data-wants]');
        expect(wants.y).toBeGreaterThanOrEqual(top.y + top.height);
        await expect(page.locator('[data-hub-feed]')).toBeHidden();
        const rows = await page.locator('[data-want-open]').evaluateAll((links) => links.map((link) => link.getBoundingClientRect()).map((box) => ({ x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width) })));
        expect(rows).toHaveLength(2);
        expect(rows[0].width).toBeGreaterThanOrEqual(Math.round(wants.width));
        expect(rows[1].x).toBe(rows[0].x);
        expect(rows[1].y).toBeGreaterThan(rows[0].y);
      }

      // 頼んだ物（一覧）
      await page.goto('/requests', { waitUntil: 'networkidle' });
      await expect(page.locator('[data-want-item]')).toHaveCount(2);
      expect(await overflow(page), '頼んだ物').toBeLessThanOrEqual(0);
      if (wide) {
        // 一覧は左の列。ここには、いちばん新しい物の中身だけ。列の、その行に印
        await expect(page.locator('[data-requests-pane] [data-request-title]')).toHaveText('植木の土が乾いたら、光って知らせる札。');
        await expect(page.locator('[data-requests-list]')).toBeHidden();
        const rail = await boxOf(page, '[data-rail]');
        const pane = await boxOf(page, '[data-requests-pane]');
        expect(pane.x).toBeGreaterThanOrEqual(rail.x + rail.width);
        await expect(page.locator('[data-rail-wants] a[aria-current="true"]')).toHaveAttribute('href', `/requests/${ids[1]}`);
        expect(details).toEqual([`/api/account/wants/${ids[1]}`]);
      } else {
        // 一覧だけ。中身は出さず、読みにも行かない
        await expect(page.locator('[data-requests-pane]')).toBeHidden();
        expect(details).toEqual([]);
        // 行は、画面の幅いっぱい
        const row = await boxOf(page, '[data-want-open]');
        expect(row.x).toBe(0);
        expect(row.width).toBe(width);
      }

      // 頼んだ物の1件（PC は左の列の行から、モバイルは一覧の行から）
      await page.locator(wide ? `[data-rail-wants] a[href$="${ids[0]}"]` : `[data-want-open][href$="${ids[0]}"]`).click();
      await expect(page).toHaveURL(new RegExp(`/requests/${ids[0]}$`));
      await expect(page.locator('[data-request-title]')).toHaveText('机の端に付く、小さな明かり。');
      await expect(page.locator('h1')).toHaveCount(1);
      expect(await overflow(page), '頼んだ物の1件').toBeLessThanOrEqual(0);
      if (wide) {
        await expect(page.locator('[data-rail-wants] a[aria-current="page"]')).toHaveAttribute('href', `/requests/${ids[0]}`);
        await expect(page.getByRole('link', { name: copy.site.requests.back })).toBeHidden();
      } else {
        await expect(page.locator('[data-requests-list]')).toBeHidden();
        await page.getByRole('link', { name: copy.site.requests.back }).click();
        await expect(page).toHaveURL(/\/requests$/);
      }

      // 作られた物の1件
      await page.goto('/made/keypad-4', { waitUntil: 'networkidle' });
      expect(await overflow(page), '作られた物の1件').toBeLessThanOrEqual(0);
      const stage = await boxOf(page, '[data-made-stage]');
      const parts = await boxOf(page, '[data-made-parts]');
      if (wide) expect(parts.x).toBeGreaterThanOrEqual(stage.x + stage.width);
      else expect(parts.y).toBeGreaterThanOrEqual(stage.y + stage.height);
      // 回す、寄るボタン：PC では見える。モバイルでは、キーボードで来たときにだけ出る
      const keys = page.locator('[data-shape-keys]');
      expect(await keys.evaluate((node) => getComputedStyle(node).opacity)).toBe(wide ? '1' : '0');
      await shapeReady(page);
      await page.locator('[data-shape-left]').focus();
      expect(await keys.evaluate((node) => getComputedStyle(node).opacity)).toBe('1');
      const before = await turnOf(page);
      await page.keyboard.press('Enter');
      await expect.poll(() => turnOf(page)).not.toBe(before);
    });
  }

  test('HTML は、端末で変えない：電話の名乗りでも、PC の名乗りでも、同じ HTML', async () => {
    const member = await visitorOf('member');
    const phone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
    const desk = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
    for (const path of ['/home', '/requests', '/made/keypad-4']) {
      const [a, b] = await Promise.all([member.fetch(path, { headers: { 'User-Agent': phone, 'Sec-CH-UA-Mobile': '?1' } }), member.fetch(path, { headers: { 'User-Agent': desk, 'Sec-CH-UA-Mobile': '?0' } })]);
      expect(a.status, path).toBe(200);
      expect(await a.text(), path).toBe(await b.text());
      expect(a.headers.get('Vary') ?? '', path).not.toMatch(/user-agent/i);
    }
  });

  test('モバイル：部品を選ぶと、印の付いた形が、同じ画面に見えている（形が上に残る）。背の低い画面では残さない', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    await keepLocal(page);
    await page.goto('/made/keypad-4');
    await shapeReady(page);
    const groups = groupParts(dataOf('keypad-4').parts);
    // 一覧の下の方の行（最初の画面には入っていない行）
    const group = groups[groups.length - 2];
    const row = page.locator(`[data-part-group="${group.key}"]`);
    expect((await row.boundingBox())!.y).toBeGreaterThan(844);
    // 行を、形の下（画面の下の方）まで送る
    await row.evaluate((node) => window.scrollTo(0, node.getBoundingClientRect().top + window.scrollY - 600));
    // 使い方の文は、指の文だけが見える（PC の文は、出さない）
    await expect(page.locator('[data-shape] [role="status"]').getByText(text.shape.hintTouch)).toBeVisible();
    await expect(page.locator('[data-shape] [role="status"]').getByText(text.shape.hint)).toBeHidden();
    await row.tap();
    await expect(row).toHaveAttribute('aria-pressed', 'true');
    await expect(canvas(page)).toHaveAttribute('data-marked', String(group.refs.length));
    await expect(canvas(page)).toHaveAttribute('data-open', '1.00');
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
    // 形の全部と、選んだ行が、上の帯と下の帯の間に見えている
    const shape = (await canvas(page).boundingBox())!;
    const picked = (await row.boundingBox())!;
    const stage = (await page.locator('[data-made-stage]').boundingBox())!;
    // 上の帯（中のページは画面の上から 56px。DESIGN005）に隠れない
    expect(shape.y).toBeGreaterThanOrEqual(56);
    expect(shape.y + shape.height).toBeLessThanOrEqual(stage.y + stage.height);
    expect(stage.y + stage.height).toBeLessThanOrEqual(picked.y);
    expect(picked.y + picked.height).toBeLessThanOrEqual(844);
    await expect(row).toBeInViewport({ ratio: 1 });
    // 動かす所（開くつまみと、戻す）は、絵の下で、見る台の中（DESIGN005。形の全部が見えるように、絵に重ねない）
    const controls = (await page.locator('[data-shape-controls]').boundingBox())!;
    expect(controls.y).toBeGreaterThanOrEqual(shape.y + shape.height);
    expect(controls.y + controls.height).toBeLessThanOrEqual(stage.y + stage.height);
    // 部品を選ぶと、使い方の文の代わりに、選んだ部品を言う（DESIGN005）
    await expect(page.locator('[data-shape] [role="status"] [data-selected-part]')).toBeVisible();
    await expect(page.locator('[data-shape] [role="status"]').getByText(text.shape.hintTouch)).toHaveCount(0);

    // 背の低い画面（横向きの電話）：形は上に残さない（一覧を見る場所がなくなるため）
    expect(await page.locator('[data-made-stage]').evaluate((node) => getComputedStyle(node).position)).toBe('sticky');
    await page.setViewportSize({ width: 844, height: 390 });
    expect(await page.locator('[data-made-stage]').evaluate((node) => getComputedStyle(node).position)).toBe('relative');
    await context.close();
  });

  test('寄る：2本の指でつまむ（モバイル）。Ctrl とホイール（PC）。ふつうのホイールは、ページのスクロールに渡す', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/made/lamp');
    await shapeReady(page);
    const zoomOf = async () => Number((await canvas(page).getAttribute('data-zoom')) ?? '1');
    expect(await zoomOf()).toBe(1);
    // ふつうのホイール：寄らない。ページに渡す（止めない）
    const plain = await canvas(page).evaluate((element) => element.dispatchEvent(new WheelEvent('wheel', { deltaY: -120, bubbles: true, cancelable: true })));
    expect(plain).toBe(true);
    expect(await zoomOf()).toBe(1);
    // Ctrl とホイール：寄る。ページは拡大しない（止める）
    const held = await canvas(page).evaluate((element) => element.dispatchEvent(new WheelEvent('wheel', { deltaY: -120, ctrlKey: true, bubbles: true, cancelable: true })));
    expect(held).toBe(false);
    expect(await zoomOf()).toBeLessThan(1);
    await page.locator('[data-shape-reset]').click();
    expect(await zoomOf()).toBe(1);

    // 2本の指：広げると寄り、つまむと離れる。その間は、回らない
    const start = await turnOf(page);
    const pinch = (from: number, to: number) =>
      canvas(page).evaluate(
        (element, [a, b]) => {
          const rect = element.getBoundingClientRect();
          const mid = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
          const fire = (type: string, id: number, x: number) => element.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: id === 11, clientX: x, clientY: mid.y, bubbles: true }));
          fire('pointerdown', 11, mid.x - a / 2);
          fire('pointerdown', 12, mid.x + a / 2);
          for (let step = 1; step <= 6; step += 1) {
            const span = a + ((b - a) * step) / 6;
            fire('pointermove', 11, mid.x - span / 2);
            fire('pointermove', 12, mid.x + span / 2);
          }
          fire('pointerup', 11, mid.x - b / 2);
          fire('pointerup', 12, mid.x + b / 2);
        },
        [from, to],
      );
    await pinch(80, 200);
    const near = await zoomOf();
    expect(near).toBeLessThan(1);
    expect(await turnOf(page)).toBe(start);
    await pinch(200, 80);
    expect(await zoomOf()).toBeGreaterThan(near);
    // 部品を選んだことにもしない
    await expect(page.locator('[data-part-group][aria-pressed="true"]')).toHaveCount(0);
  });

  // DESIGN005：一覧、入口、ハブ、読みこみ中の下の絵は、今の設計の立体を撮った絵（StudioImage）になった。前の版の絵は「絵」の切り替えにだけ残る
  test('絵が前の版の設計の物：その絵が出る所（1件の「絵」）で断る。今の設計を撮った絵（一覧のカード、読みこみ中の下の絵）には出さない', async ({ page }) => {
    expect(MADE.filter((item) => item.behind).map((item) => item.slug)).toEqual(['keypad-4', 'lamp', 'light-3']);
    await page.goto('/made');
    await expect(page.locator('[data-made-card]')).toHaveCount(MADE.length);
    await expect(page.locator('[data-made-card] [data-made-behind]')).toHaveCount(0);
    for (const item of MADE) {
      await page.goto(`/made/${item.slug}#pictures`, { waitUntil: 'networkidle' });
      await expect(page.locator('[data-made-views]')).toBeVisible();
      const note = page.locator('[data-made-view="pictures"] [data-made-behind]');
      if (item.behind) await expect(note).toHaveText(text.behind);
      else await expect(note).toHaveCount(0);
    }
    // 読みこみ中の文：前の版の断りは足さない（下の絵は、今の設計を撮った絵）
    const release = await openWhileLoading(page, 'keypad-knob');
    await expect(page.locator('[data-shape] [role="status"]')).toHaveText(`${text.shape.loading} ${copy.site.landing.made.note}`);
    release();
    await shapeReady(page);
  });
});

// ---------------------------------------------------------------- ハブの「知らせ」
test.describe('ハブ：知らせ（本人の記録からだけ作る）', () => {
  test.afterAll(async () => {
    await clear(await visitorOf('member'));
    await clear(await visitorOf('pageLeaver'));
  });

  test('並べ方：新しい日が上。同じ日は、返事、進み具合。伝えたことは知らせにしない。進み具合が変わった日が残っていない物は、出さない', () => {
    const want = (id: string, created_day: string, more: Partial<OwnWant> = {}): OwnWant => ({ id, want: `物${id}`, created_day, status: 'received', status_day: null, reply_day: null, ...more });
    const events = eventsOf([
      want('c', '2026-12-10', { status: 'designing', status_day: '2026-12-12', reply_day: '2026-12-12' }),
      want('b', '2026-12-09', { status: 'read' }),
      want('a', '2026-12-08', { status: 'read', status_day: '2026-12-13' }),
    ]);
    // 伝えたこと（本人がしたこと）は、頼んだ物の一覧にあるので、知らせにしない（DESIGN005）
    expect(events.map((event) => `${event.day} ${event.kind} ${event.id}`)).toEqual(['2026-12-13 status a', '2026-12-12 reply c', '2026-12-12 status c']);
    // 受け取っただけの物に、「受け取りました」になった、を出さない
    expect(eventsOf([want('x', '2026-12-01', { status_day: '2026-12-01' })])).toEqual([]);
    expect(eventsOf([])).toEqual([]);
  });

  test('画面：進み具合が変わった、返事が届いた、が出る。伝えたこと、返事の文、ほかの人の物、まだない工程は出ない', async ({ page }) => {
    const member = await visitorOf('member');
    const other = await visitorOf('pageLeaver');
    const operator = await visitorOf('operator');
    await clear(member);
    await clear(other);
    const first = '机の端に付く、小さな明かり。';
    const second = '植木の土が乾いたら、光って知らせる札。';
    const firstId = await ask(member, { want: first });
    const secondId = await ask(member, { want: second });
    const theirs = 'ほかの人の、欲しい物。';
    await ask(other, { want: theirs });
    expect((await operator.post(`/api/review/wants/${firstId}/status`, { status: 'read' })).status).toBe(200);
    const answer = '返事の文そのものは、ハブには出さない。';
    expect((await reply(operator, secondId, answer)).status).toBe(200);

    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, SOON_PEOPLE.member.login);
    await page.goto('/home', { waitUntil: 'networkidle' });
    const feed = page.locator('[data-hub-feed]');
    const events = feed.locator('[data-event]');
    const say = copy.site.hub.feed;
    // 画面の並びは、本人の一覧（/api/account/wants）から作った並びと同じ
    const own = ((await (await member.fetch('/api/account/wants')).json()) as { wants: OwnWant[] }).wants;
    expect(own.map((want) => [want.id, want.status, want.status_day, want.reply_day])).toEqual([
      [secondId, 'received', null, today()],
      [firstId, 'read', today(), null],
    ]);
    expect(await events.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-event')))).toEqual(eventsOf(own).map((event) => event.kind));
    await expect(events).toHaveCount(2);
    await expect(events.nth(0)).toContainText(say.reply(second));
    await expect(events.nth(1)).toContainText(say.status(first, copy.site.hub.wants.status.read));
    // 伝えたことは、知らせにしない。伝えた物は、左の列にある（DESIGN005）
    await expect(page.locator('[data-rail-wants] a')).toHaveText([second, first]);
    await expect(events.nth(0).locator('a')).toHaveAttribute('href', `/requests/${secondId}`);
    // 返事の文、ほかの人の物は、どこにも出ない。先の段になった、とは言わない
    await expect(page.locator('[data-hub]')).not.toContainText(answer);
    await expect(page.locator('[data-hub]')).not.toContainText(theirs);
    await expect(feed).not.toContainText(copy.site.hub.wants.status.designing);
    await expect(feed).not.toContainText(copy.site.hub.wants.status.shipped);

    // 進み具合が変わった日が残っていない物：その日を、作って出さない
    d1(`UPDATE wants SET status_day = NULL WHERE id = ${quote(firstId)}`);
    await page.reload({ waitUntil: 'networkidle' });
    await expect(events).toHaveCount(1);
    await expect(feed.locator('[data-event="status"]')).toHaveCount(0);

    // まだ何も頼んでいない人：その文だけ。空の履歴も、仮の工程も描かない（DESIGN005）
    await clear(member);
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.locator('[data-wants-empty]')).toHaveText(copy.site.hub.wants.empty);
    await expect(page.locator('[data-wants-empty]')).toBeVisible();
    await expect(feed).toHaveCount(0);
    await expect(page.locator('[data-hub] [data-request-steps], [data-hub] [data-hub-track]')).toHaveCount(0);
  });
});
