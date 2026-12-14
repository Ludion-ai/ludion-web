// 作られた物の「中身」を、設計の道具（Lattice）のビルドの出力から作る（DESIGN004）。
//
//   node apps/web/scripts/make-made-data.mjs <出力の置き場>
//
// <出力の置き場>/<slug>/ に、その物のビルドの出力（manifest.json、board/、preview/）があること。
// 出す物：
//   public/site/made/<slug>.glb   立体の形（preview/case.glb から、道具の中の覚え書き extras を外した物）
//   public/site/made/<slug>.json  基板の図（表の面の銅、白い字、穴）と、部品の一覧（記号、種類、値、置き場所）
//   src/made.data.ts              一覧に出す数（基板の大きさ、層、部品の数）
// 載せない物：値段、注文できるかの判定、製造に渡すファイル、メーカーの名前と型番（bom.csv の4列目から後ろは読まない）。
// 形と数字は描き直さない。座標は mm のまま、小数2桁に丸めるだけ。

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const sourceDir = process.argv[2];
if (!sourceDir) {
  console.error('使い方: node apps/web/scripts/make-made-data.mjs <出力の置き場>');
  process.exit(1);
}

const SLUGS = ['keypad-4', 'keypad-knob', 'lamp', 'light-3'];
const webDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(webDir, 'public', 'site', 'made');
mkdirSync(outDir, { recursive: true });

const round = (value, digits = 2) => Number(value.toFixed(digits));
const text = (value) => String(round(value));

/** 抵抗とコンデンサの値を、人が読む形に（220 Ω、5.1 kΩ、100 nF、15 pF）。 */
function unit(value, steps) {
  for (const [scale, name] of steps) if (value >= scale * 0.9995) return `${Number((value / scale).toPrecision(3))} ${name}`;
  throw new Error(`値が小さすぎる: ${value}`);
}
const ohms = (value) => unit(value, [[1e6, 'MΩ'], [1e3, 'kΩ'], [1, 'Ω']]);
const farads = (value) => unit(value, [[1e-6, 'µF'], [1e-9, 'nF'], [1e-12, 'pF']]);

/** bom.csv の「種類」と「説明」から、画面に出す種類と値を決める。知らない物は止める（黙って出さない）。 */
function describe(type, description) {
  const number = (pattern) => {
    const found = description.match(pattern);
    if (!found) throw new Error(`値が読めない: ${type} ${description}`);
    return Number(found[1]);
  };
  switch (type) {
    case 'Resistor':
      return { kind: 'resistor', value: ohms(number(/resistor ([\d.e+-]+) ohm/)) };
    case 'Capacitor':
      return { kind: 'capacitor', value: farads(number(/capacitor ([\d.e+-]+)/)) };
    case 'Led':
      if (description !== 'LED white 0603') throw new Error(`知らない LED: ${description}`);
      return { kind: 'led-white', value: '' };
    case 'McuChip':
      return { kind: 'mcu', value: '' };
    case 'UsbCData':
      return { kind: 'usbc-data', value: '' };
    case 'UsbCPower':
      return { kind: 'usbc-power', value: '' };
    case 'KeyButton':
      return { kind: 'button', value: '' };
    case 'KeySwitch':
      return { kind: 'keyswitch', value: '' };
    case 'RotaryEncoder':
      return { kind: 'encoder', value: '' };
    case 'CatalogChip':
      if (description === 'QSPI flash') return { kind: 'flash', value: '' };
      if (description === 'crystal') return { kind: 'crystal', value: '' };
      if (description === 'ESD protection') return { kind: 'esd', value: '' };
      if (/^LDO regulator [\d.]+ V$/.test(description)) return { kind: 'regulator', value: `${number(/regulator ([\d.]+) V/)} V` };
  }
  throw new Error(`知らない部品: ${type} ${description}`);
}

/** 1行を、カンマで分ける（引用符の中のカンマは分けない）。読むのは頭の3列だけ。 */
function firstColumns(line) {
  const cells = [];
  let cell = '';
  let quoted = false;
  for (const char of line) {
    if (char === '"') quoted = !quoted;
    else if (char === ',' && !quoted) {
      cells.push(cell);
      cell = '';
      if (cells.length === 3) return cells;
    } else cell += char;
  }
  cells.push(cell);
  return cells.slice(0, 3);
}

/** glb を読み、道具の中の覚え書き（extras）を外して書き直す。部品ごとの箱（mm）も返す。 */
function readGlb(file) {
  const bytes = readFileSync(file);
  if (bytes.toString('latin1', 0, 4) !== 'glTF' || bytes.readUInt32LE(4) !== 2) throw new Error(`glb ではない: ${file}`);
  const jsonLength = bytes.readUInt32LE(12);
  if (bytes.toString('latin1', 16, 20) !== 'JSON') throw new Error(`glb の頭が JSON ではない: ${file}`);
  const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength));
  const rest = bytes.subarray(20 + jsonLength);

  const boxes = new Map();
  for (const node of gltf.nodes) {
    if (node.mesh === undefined || node.translation || node.rotation || node.scale || node.matrix) continue;
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (const primitive of gltf.meshes[node.mesh].primitives) {
      const accessor = gltf.accessors[primitive.attributes.POSITION];
      for (let axis = 0; axis < 3; axis += 1) {
        min[axis] = Math.min(min[axis], accessor.min[axis]);
        max[axis] = Math.max(max[axis], accessor.max[axis]);
      }
    }
    boxes.set(node.name, { min, max });
  }

  const strip = (value) => {
    if (Array.isArray(value)) value.forEach(strip);
    else if (value && typeof value === 'object') {
      delete value.extras;
      Object.values(value).forEach(strip);
    }
  };
  strip(gltf);
  let json = Buffer.from(JSON.stringify(gltf), 'utf8');
  if (json.length % 4) json = Buffer.concat([json, Buffer.alloc(4 - (json.length % 4), 0x20)]);
  const head = Buffer.alloc(20);
  head.write('glTF', 0, 'latin1');
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(20 + json.length + rest.length, 8);
  head.writeUInt32LE(json.length, 12);
  head.write('JSON', 16, 'latin1');
  return { glb: Buffer.concat([head, json, rest]), boxes, names: gltf.nodes.map((node) => node.name) };
}

/** 基板の図の1つの形を、SVG の道の文字に。y は、上から見た向きに合わせて逆にする。 */
function flash(element) {
  const x = element.x;
  const y = -element.y;
  const shape = element.s;
  if (shape.k === 'circle') {
    const r = shape.d / 2;
    return `M${text(x - r)} ${text(y)}a${text(r)} ${text(r)} 0 1 0 ${text(shape.d)} 0a${text(r)} ${text(r)} 0 1 0 ${text(-shape.d)} 0z`;
  }
  if (shape.k === 'rect') return `M${text(x - shape.w / 2)} ${text(y - shape.h / 2)}h${text(shape.w)}v${text(shape.h)}h${text(-shape.w)}z`;
  if (shape.k === 'obround') {
    const r = Math.min(shape.w, shape.h) / 2;
    const w = shape.w - 2 * r;
    const h = shape.h - 2 * r;
    return `M${text(x - w / 2)} ${text(y - shape.h / 2)}h${text(w)}a${text(r)} ${text(r)} 0 0 1 ${text(r)} ${text(r)}v${text(h)}a${text(r)} ${text(r)} 0 0 1 ${text(-r)} ${text(r)}h${text(-w)}a${text(r)} ${text(r)} 0 0 1 ${text(-r)} ${text(-r)}v${text(-h)}a${text(r)} ${text(r)} 0 0 1 ${text(r)} ${text(-r)}z`;
  }
  throw new Error(`知らない形: ${JSON.stringify(shape)}`);
}

/** 線を、太さごとに1本の道にまとめる。 */
function strokes(elements) {
  const byWidth = new Map();
  for (const element of elements) {
    if (element.t !== 'line') continue;
    const d = `M${text(element.a[0])} ${text(-element.a[1])}L${text(element.b[0])} ${text(-element.b[1])}`;
    byWidth.set(element.w, (byWidth.get(element.w) ?? '') + d);
  }
  return [...byWidth].sort((a, b) => a[0] - b[0]).map(([w, d]) => ({ w: round(w, 3), d }));
}

const facts = {};
for (const slug of SLUGS) {
  const dir = join(sourceDir, slug);
  const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
  const board = JSON.parse(readFileSync(join(dir, 'preview', 'board.json'), 'utf8'));
  if (board.units !== 'mm') throw new Error(`${slug}: 基板の単位が mm ではない`);
  const { glb, boxes, names } = readGlb(join(dir, 'preview', 'case.glb'));
  for (const needed of ['base', 'lid', 'board']) if (!boxes.has(needed)) throw new Error(`${slug}: 形に ${needed} がない`);

  const rows = readFileSync(join(dir, 'board', 'bom.csv'), 'utf8').trim().split(/\r?\n/);
  if (firstColumns(rows[0]).join(',') !== 'designator,type,description') throw new Error(`${slug}: bom.csv の頭が違う`);
  const parts = rows.slice(1).map((row) => {
    const [ref, type, description] = firstColumns(row);
    // 1つの部品が、いくつかの形に分かれていることがある（「part:SW5 の体」「part:SW5 の軸」）。合わせた箱にする
    const own = [...boxes].filter(([name]) => name === `part:${ref}` || name.startsWith(`part:${ref} `)).map(([, value]) => value);
    if (own.length === 0) throw new Error(`${slug}: 形に部品 ${ref} がない`);
    const box = { min: [0, 1].map((axis) => Math.min(...own.map((one) => one.min[axis]))), max: [0, 1].map((axis) => Math.max(...own.map((one) => one.max[axis]))) };
    return {
      ref,
      ...describe(type, description),
      // 上から見た箱（左上の x、y と、幅、高さ。mm）
      box: [round(box.min[0]), round(-box.max[1]), round(box.max[0] - box.min[0]), round(box.max[1] - box.min[1])],
    };
  });

  const top = board.layers.F_Cu;
  const outline = `M${board.outline.map(([x, y]) => `${text(x)} ${text(-y)}`).join('L')}z`;
  const draw = {
    outline,
    traces: strokes(top),
    pads: top.filter((element) => element.t === 'flash').map(flash).join(''),
    silk: strokes(board.layers.F_SilkScreen),
    holes: board.drills.map((drill) => [round(drill.x), round(-drill.y), round(drill.d), ...(drill.x2 === undefined ? [] : [round(drill.x2), round(-drill.y2)])]),
  };
  const xs = board.outline.map((point) => point[0]);
  const ys = board.outline.map((point) => point[1]);
  const size = { w: round(manifest.board.width), h: round(manifest.board.height), t: round(manifest.board.thickness), layers: manifest.board.layers };
  if (Math.abs(Math.max(...xs) - Math.min(...xs) - size.w) > 0.01 || Math.abs(Math.max(...ys) - Math.min(...ys) - size.h) > 0.01) throw new Error(`${slug}: 基板の外形と大きさが合わない`);

  const view = [round(Math.min(...xs)), round(-Math.max(...ys)), size.w, size.h];
  writeFileSync(join(outDir, `${slug}.glb`), glb);
  writeFileSync(join(outDir, `${slug}.json`), `${JSON.stringify({ slug, board: size, view, draw, parts })}\n`);
  facts[slug] = { board: size, parts: parts.length, groups: new Set(parts.map((part) => `${part.kind}:${part.value}`)).size, caps: names.some((name) => /^(keycap|knob):/.test(name)) };
  console.log(`${slug}: 基板 ${size.w} × ${size.h} mm、部品 ${parts.length}、形 ${Math.round(glb.length / 1024)} KB`);
}

const lines = [
  '// 作られた物の数（基板の大きさ、層、部品の数）。scripts/make-made-data.mjs が、設計の道具のビルドの出力から作る。手で書き換えない。',
  '// 中身の全部（基板の図、部品の一覧）は public/site/made/<slug>.json、立体の形は public/site/made/<slug>.glb。',
  '',
  "import type { MadeSlug } from './made';",
  '',
  'export interface MadeFacts {',
  '  /** 基板の幅、奥行き、厚さ（mm）と、銅の層の数 */',
  '  board: { w: number; h: number; t: number; layers: number };',
  '  /** 基板に載る部品の数 */',
  '  parts: number;',
  '  /** 部品の一覧の行の数（同じ種類、同じ値をまとめた数） */',
  '  groups: number;',
  '  /** キーの頭（ふたと一緒に動く物）があるか */',
  '  caps: boolean;',
  '}',
  '',
  `export const MADE_FACTS: Record<MadeSlug, MadeFacts> = ${JSON.stringify(facts, null, 2).replace(/"([a-z]+)":/g, '$1:').replace(/"/g, "'")};`,
  '',
];
writeFileSync(join(webDir, 'src', 'made.data.ts'), lines.join('\n'));
