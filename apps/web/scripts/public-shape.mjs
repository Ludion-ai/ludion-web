import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

/** 設計の道具が出す単一のバッファだけを扱う。頂点も法線も丸めない。 */
function pack(gltf, bin) {
  const accessors = [];
  const views = [];
  const used = new Map();
  const data = [];
  let offset = 0;
  const copy = (index) => {
    const source = gltf.accessors[index];
    const view = gltf.bufferViews[source.bufferView];
    if (view.buffer !== 0 || view.byteStride || source.sparse || source.byteOffset) throw new Error('未対応の頂点形式');
    let body = bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
    let componentType = source.componentType;
    // すべて収まるときだけ、面の頂点番号を32ビットから16ビットにする。
    if (componentType === 5125 && source.type === 'SCALAR') {
      const values = new Uint32Array(body.buffer, body.byteOffset, source.count);
      if (values.every((i) => i < 65535)) {
        body = Buffer.from(Uint16Array.from(values).buffer);
        componentType = 5123;
      }
    }
    const key = createHash('sha256').update(body).update(JSON.stringify([componentType, source.type, source.count, view.target])).digest('hex');
    if (used.has(key)) return used.get(key);
    const next = accessors.length;
    used.set(key, next);
    accessors.push({ ...source, componentType, bufferView: next });
    views.push({ ...view, byteOffset: offset, byteLength: body.length });
    const pad = (4 - (body.length % 4)) % 4;
    data.push(body, Buffer.alloc(pad));
    offset += body.length + pad;
    return next;
  };
  for (const mesh of gltf.meshes) {
    for (const primitive of mesh.primitives) {
      // 設計ツール内部の面番号は表示にも部品選択にも使わない。
      delete primitive.attributes._FACE_ID;
      for (const [name, index] of Object.entries(primitive.attributes)) primitive.attributes[name] = copy(index);
      primitive.indices = copy(primitive.indices);
    }
  }
  gltf.accessors = accessors;
  gltf.bufferViews = views;
  gltf.buffers = [{ byteLength: offset }];
  const head = Buffer.alloc(8);
  head.writeUInt32LE(offset, 0);
  head.write('BIN\0', 4, 'latin1');
  return Buffer.concat([head, ...data]);
}

/** glb を読み、道具の中の覚え書き（extras）を外して書き直す。部品ごとの箱（mm）も返す。 */
export function readGlb(file) {
  const bytes = readFileSync(file);
  if (bytes.toString('latin1', 0, 4) !== 'glTF' || bytes.readUInt32LE(4) !== 2) throw new Error(`glb ではない: ${file}`);
  const jsonLength = bytes.readUInt32LE(12);
  if (bytes.toString('latin1', 16, 20) !== 'JSON') throw new Error(`glb の頭が JSON ではない: ${file}`);
  const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength));
  if (bytes.toString('latin1', 24 + jsonLength, 28 + jsonLength) !== 'BIN\0') throw new Error('形の本体がない');
  const bin = bytes.subarray(28 + jsonLength);

  const boxes = new Map();
  for (const node of gltf.nodes) {
    if (node.mesh === undefined) continue;
    if (node.translation || node.rotation || node.scale || node.matrix || !gltf.nodes[0].children.includes(gltf.nodes.indexOf(node))) {
      throw new Error('根の下に別の座標があるため外寸を出せない');
    }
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
  for (const material of gltf.materials) delete material.name;
  for (const mesh of gltf.meshes) delete mesh.name;

  // 製品座標（mm）で、キーやつまみも含む、組み立て時の全頂点の外寸。製造の公差は含めない。
  if (!gltf.nodes[0].scale?.every((n) => n === 0.001)) throw new Error('mm 単位でない');
  const bounds = [...boxes.values()];
  const outer = [0, 1, 2].map((i) => Number((Math.max(...bounds.map((a) => a.max[i])) - Math.min(...bounds.map((a) => a.min[i]))).toFixed(2)));
  const rest = pack(gltf, bin);
  let json = Buffer.from(JSON.stringify(gltf), 'utf8');
  if (json.length % 4) json = Buffer.concat([json, Buffer.alloc(4 - (json.length % 4), 0x20)]);
  const head = Buffer.alloc(20);
  head.write('glTF', 0, 'latin1');
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(20 + json.length + rest.length, 8);
  head.writeUInt32LE(json.length, 12);
  head.write('JSON', 16, 'latin1');
  return { glb: Buffer.concat([head, json, rest]), outer, boxes, names: gltf.nodes.map((node) => node.name) };
}
