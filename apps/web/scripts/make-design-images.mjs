// 新しいサイトの絵を作る（DESIGN001）。オーナーの裏方の道具で、作った絵はコミットする。
//   apps/web/public/site/<名前>-<幅>.webp
//
// node scripts/make-design-images.mjs <元の絵のあるフォルダ>
//
// 元の絵は、設計の道具が出した 1200×900 の PNG。上に説明の帯が焼きこまれているので、上の 68px を切る。
// するのは、切ることと、縮めることと、WebP にすることだけ。形と色は描き直さない。外へはつながない。
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const sourceDir = process.argv[2];
if (!sourceDir) {
  console.error('使い方: node scripts/make-design-images.mjs <元の絵のあるフォルダ>');
  process.exit(1);
}

const outDir = join(dirname(fileURLToPath(import.meta.url)), '../public/site');
mkdirSync(outDir, { recursive: true });

/** 上の帯の高さ。 */
const BAND = 68;
const WIDTHS = [1200, 800, 480];
const QUALITY = 0.8;

/** 名前 → 元のファイル。src/siteImages.ts の一覧と同じ名前にする。 */
const IMAGES = {
  'macropad4-exploded': 'l8-photo-macropad4-exploded.png',
  'macropad4': 'l8-photo-macropad4-closed.png',
  'knob': 'l14-knob-closed.png',
  'lamp': 'm6b-photo-lamp-closed.png',
  'light3-lit': 'm6b-photo-light3-lit.png',
  'board': 'm6b-photo-lamp-board-top.png',
  'assembly': 'm6b-photo-lamp-usb.png',
  // 作られた物の1件のページの、ほかの向きの絵（DESIGN003）
  'macropad4-top': 'l8-photo-macropad4-top.png',
  'knob-exploded': 'l14-knob-exploded.png',
  'knob-top': 'l14-knob-top.png',
  'lamp-lit': 'm6b-photo-lamp-lit.png',
  'lamp-exploded': 'm6b-photo-lamp-exploded.png',
  'light3': 'm6b-photo-light3-closed.png',
};

const browser = await chromium.launch();
const page = await browser.newPage();
// 外へはつながない
await page.route('**/*', (route) => route.abort());
await page.setContent('<!doctype html><title>images</title>');

const rows = [];
for (const [name, file] of Object.entries(IMAGES)) {
  const source = `data:image/png;base64,${readFileSync(join(sourceDir, file)).toString('base64')}`;
  const made = await page.evaluate(
    async ({ source, band, widths, quality }) => {
      const blob = await (await fetch(source)).blob();
      const full = await createImageBitmap(blob);
      const out = [];
      for (const width of widths) {
        const height = Math.round(((full.height - band) * width) / full.width);
        const bitmap = await createImageBitmap(blob, 0, band, full.width, full.height - band, { resizeWidth: width, resizeHeight: height, resizeQuality: 'high' });
        const canvas = new OffscreenCanvas(width, height);
        canvas.getContext('2d').drawImage(bitmap, 0, 0);
        const webp = await canvas.convertToBlob({ type: 'image/webp', quality });
        const bytes = new Uint8Array(await webp.arrayBuffer());
        let text = '';
        for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        out.push({ width, height, base64: btoa(text) });
      }
      return out;
    },
    { source, band: BAND, widths: WIDTHS, quality: QUALITY },
  );
  for (const { width, height, base64 } of made) {
    const path = join(outDir, `${name}-${width}.webp`);
    writeFileSync(path, Buffer.from(base64, 'base64'));
    rows.push(`| public/site/${name}-${width}.webp | ${file} | ${width}×${height} | ${statSync(path).size} |`);
  }
}
await browser.close();

console.log('| ファイル | 元のファイル | 大きさ | バイト |\n| --- | --- | --- | --- |');
console.log(rows.join('\n'));
