// 設計の立体を撮り直し、曲面の地を描く。公開するのは WebP だけ。ビルドには不要。
// node scripts/make-studio.mjs [Blender の実行ファイル]（Blender 5.3）
// 形と光は render、切り出しと縮小は Playwright のブラウザで行う。外へつながない。
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const source = join(import.meta.dirname, '../public/site/made');
const dest = join(import.meta.dirname, '../public/site/studio');
const temp = mkdtempSync(join(tmpdir(), 'ludion-image-'));
// 開いた量、横の角度、仰角、傾き。組んだ形と開いた形を同じ設計から出す。
const views = {
  'keypad-4': [[0, -35, 32, -9], [1.6, -36, 29, -22]],
  'keypad-knob': [[0, -32, 34, -9], [1.44, -32, 25, -12]],
  lamp: [[0, -35, 34, -9], [1.7, -33, 32, -11]],
  'light-3': [[0, -30, 35, -9], [1.74, -28, 35, -10]],
};

function render(slug, name, view) {
  execFileSync(process.argv[2] || 'blender', [
    '--background', '--factory-startup', '--disable-autoexec', '--threads', '6', '--python-exit-code', '1',
    '--python', join(import.meta.dirname, 'make-studio.py'), '--', source, temp, slug, name,
    slug === 'keypad-4' ? '1680' : '1280', ...view.map(String),
  ]);
  return readFileSync(join(temp, name + '.png')).toString('base64');
}

// 折り返す三つの面。縁と反射の幅は画面に対して固定し、面の厚みで濃淡を変える。
function surface(light) {
  const { abs, min, max, cos, sin, exp, tanh } = Math;
  const glow = (x, w) => exp(-x * x / (w * w));
  const soft = v => 0.5 + 0.5 * tanh(v);
  const cover = v => min(1, max(0, v));
  const canvas = document.createElement('canvas');
  canvas.width = 3800;
  canvas.height = 2240;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(canvas.width, canvas.height);
  let state = 1092;
  const noise = () => ((state = (state * 1664525 + 1013904223) >>> 0) / 4294967295);
  let y, l;
  function sheet(u, v, hot, edge, ridge, lines = 0) {
    const thickness = abs(v - u) + 0.0001;
    const d = Math.sign(v - u) * (y - u);
    const t = d / thickness;
    const core = glow(t - 0.18, 0.27) * 30 + glow(t - 0.86, 0.26) * 52 + 7 - 17 * glow(t - 0.58, 0.22);
    const striation = lines ? max(0, cos(t * Math.PI * lines * 2)) ** 12 * 12 * glow(t - 0.87, 0.32) : 0;
    const rim = glow(d, 0.001) * 0.83 + glow(d, 0.003) * 0.17 + glow(d, 0.015) * 0.06;
    const lip = glow(d - thickness, 0.0017) * 0.27 + glow(d - thickness, 0.007) * 0.14;
    let color = core * (0.3 + 1.45 * hot) + striation;
    color += glow(t - 0.06, 0.088) * (54 + 99 * hot) * ridge;
    color += glow(t - 0.97, 0.048) * (72 + 135 * hot) * edge;
    const alpha = 0.93 * soft(d * 1600) * soft((thickness - d) * 1250);
    l += (color - l) * alpha + (rim * ridge + lip * edge) * (114 + 180 * hot);
  }
  let index = 0;
  for (let row = 0; row < canvas.height; row++) {
    y = row / canvas.height;
    for (let col = 0; col < canvas.width; col++) {
      const x = col / canvas.width;
      l = 4 + 9 * glow(y + 0.13, 0.6) * glow(x - 0.3, 0.72) + 32 * glow(y - 0.52, 0.3) * glow(x - 0.75, 0.29);
      if (light) {
        sheet(0.67 + 0.23 * sin(x * 5.4) - 0.42 * glow(x - 0.82, 0.17), 0.72 + 0.19 * sin(x * 5.3 + 0.16) - 0.25 * glow(x - 0.83, 0.27), glow(x - 0.67, 0.12), 0.27, 0.49, 26);
        sheet(0.55 + 0.16 * sin((x - 0.14) * 6) - 0.51 * glow(x - 1.07, 0.35), 0.56 + 0.22 * glow(x - 0.415, 0.29) - 0.36 * glow(x - 1.18, 0.35), glow(x - 0.875, 0.108) + 0.65 * glow(x - 0.25, 0.081), 0.23, 0.93);
        sheet(0.76 + 0.11 * sin((x - 0.21) * 6) - 0.33 * glow(x - 1.125, 0.265), 1.06 - 0.77 * glow(x - 1.07, 0.29), 0.5 * glow(x - 0.48, 0.14), 0.39, 0.63, 20);
        l = 255 - 0.83 * l;
      } else {
        sheet(0.69 + 0.18 * sin(x * 4.91) - 0.48 * glow(x - 0.93, 0.27), 0.83 + 0.15 * sin(x * 5.8 + 0.27) - 0.31 * glow(x - 0.91, 0.22), glow(x - 0.66, 0.18), 0.5, 0.25, 64);
        sheet(0.78 + 0.096 * sin((x - 0.12) * 7) - 0.53 * glow(x - 1.105, 0.32), 0.70 + 0.24 * glow(x - 0.415, 0.29) - 0.16 * glow(x - 1.09, 0.35), glow(x - 0.875, 0.12) + 0.26 * glow(x - 0.13, 0.11), 0.23, 0.93);
        sheet(0.9 + 0.11 * sin((x - 0.21) * 6) - 0.34 * glow(x - 0.926, 0.29), 1.07 - 0.5 * glow(x - 0.94, 0.3), 0.5 * glow(x - 0.44, 0.14), 0.6, 0.68, 23);
        l = 4 + (l - 4) * cover(0.055 + 1.22 * soft((x - 0.47) * 5.3) + 0.3 * glow(x, 0.14) * glow(y - 0.85, 0.2));
      }
      l += (noise() + noise() - 1) * 2.9;
      const cool = light ? 1.7 : min(6, l * 0.056 + 1);
      image.data[index++] = l - cool;
      image.data[index++] = l;
      image.data[index++] = l + cool;
      image.data[index++] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

async function save(page, src, name, sizes) {
  for (const w of sizes) {
    const data = await page.evaluate(async ({ src, w }) => {
      let image = src;
      if (typeof src === 'string') {
        image = new Image();
        image.src = 'data:image/png;base64,' + src;
        await image.decode();
      }
      const c = document.createElement('canvas');
      c.width = w;
      c.height = Math.round(w * image.height / image.width);
      const ctx = c.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image, 0, 0, w, c.height);
      return c.toDataURL('image/webp', 0.9).split(',')[1];
    }, { src, w });
    writeFileSync(join(dest, name + (sizes.length === 1 ? '' : '-' + w) + '.webp'), Buffer.from(data, 'base64'));
  }
}

const browser = await chromium.launch();
try {
  mkdirSync(dest, { recursive: true });
  const page = await browser.newPage();
  for (const [slug, pair] of Object.entries(views)) {
    for (const [i, view] of pair.entries()) {
      const name = slug + (i ? '-open' : '-closed');
      const sourceImage = render(slug, name, view);
      await save(page, sourceImage, name, slug === 'keypad-4' ? [360, 800, 1440] : [360, 800]);
    }
  }
  for (const light of [false, true]) {
    const sheet = await page.evaluateHandle(surface, light);
    await save(page, sheet, light ? 'silver' : 'ink', [1900]);
    await sheet.dispose();
  }
} finally {
  await browser.close();
  rmSync(temp, { recursive: true, force: true });
}
