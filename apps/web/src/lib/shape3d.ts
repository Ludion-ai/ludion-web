// 作られた物の、立体の形（DESIGN004）。設計の道具が出した形（glb）を、その場で描いて、回して見られるようにする。
// - このファイルと three は、1件のページまたは「回して見る」で形を見るときにだけ読む（components/ShapeViewer.tsx が import() する）。
// - 描くのは、動かしたときだけ（回す、開く、大きさが変わる）。止まっている間は描かない。devicePixelRatio は2まで。
// - 形のファイルは自分のサイトから読む。外へはつながない。光は、コードで作る部屋（RoomEnvironment）。絵のファイルは使わない。
// - 動きを減らす設定では、最初の回りこみも、開く動きの間も作らない（すぐにその形にする）。

import { ACESFilmicToneMapping, Box3, BoxGeometry, Color, DirectionalLight, EdgesGeometry, Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, type Object3D, PCFShadowMap, PerspectiveCamera, PMREMGenerator, Raycaster, Scene, Vector2, Vector3, WebGLRenderer } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface ShapeOptions {
  /** 形のファイル（自分のサイトの中の道） */
  url: string;
  /** 選んだ部品の印の色（CSS の値） */
  markColor: string;
  /** 動きを減らす設定 */
  reduced: boolean;
  /** 最初に、分解した状態で見せる */
  exploded?: boolean;
  /** 部品を押した（部品でない所なら null） */
  onPick: (ref: string | null) => void;
}

export interface ShapeView {
  /** 開き具合。0（組んだ形）〜 1（ふたと基板を上へ離した形） */
  setOpen: (amount: number) => void;
  /** 印を付ける部品の記号 */
  setMarked: (refs: readonly string[]) => void;
  /** 回す（度）。横と縦 */
  turn: (across: number, down: number) => void;
  /** 近づく（負）、離れる（正） */
  zoom: (step: number) => void;
  reset: () => void;
  dispose: () => void;
}

const START = { across: -38, down: 58 };
const DOWN_MIN = 8;
const DOWN_MAX = 88;
const ZOOM_MIN = 0.6;
const ZOOM_MAX = 1.8;
/** 形の中の名前（「part:R1」「part:SW5 の体」「keycap:SW1」）から、種類と部品の記号を取る。 */
function nameOf(object: Object3D): { kind: string; ref: string } | null {
  const raw: unknown = object.userData.name ?? object.name;
  if (typeof raw !== 'string') return null;
  const [kind, rest] = raw.split(':');
  return rest === undefined ? { kind, ref: '' } : { kind, ref: rest.split(' ')[0] };
}

export async function openShape(canvas: HTMLCanvasElement, options: ShapeOptions): Promise<ShapeView> {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.94;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  // 陰影が変わるのは分解で位置が変わったときだけ。視点の回転には使い回す。
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  const studio = new RoomEnvironment();
  const room = pmrem.fromScene(studio, 0.03);
  studio.dispose();
  scene.environment = room.texture;
  scene.environmentIntensity = 0.21;
  const camera = new PerspectiveCamera(20, 1, 0.005, 5);

  let disposed = false;
  let gltf;
  try {
    gltf = await new GLTFLoader().loadAsync(options.url);
  } catch (error) {
    pmrem.dispose();
    room.dispose();
    renderer.dispose();
    throw error;
  }

  // 形の根（製品の座標：mm、Z が上）。その下に、箱、ふた、基板、部品が並ぶ
  const root = gltf.scene.children[0] ?? gltf.scene;
  gltf.scene.updateMatrixWorld(true);
  const lifted: { object: Object3D; rise: number; base: number }[] = [];
  const pickable: Object3D[] = [];
  const partBoxes = new Map<string, Box3>();
  const closed = new Box3();
  for (const child of root.children) {
    const named = nameOf(child);
    if (!named) continue;
    const box = new Box3().setFromObject(child);
    // 根の向きと縮尺を外した、製品の座標の箱
    const local = box.clone().applyMatrix4(root.matrixWorld.clone().invert());
    closed.union(local);
    if (named.kind === 'part') {
      partBoxes.set(named.ref, (partBoxes.get(named.ref) ?? new Box3()).union(local));
      pickable.push(child);
    } else if (named.kind === 'keycap' || named.kind === 'knob') pickable.push(child);
  }
  const height = Math.max(closed.max.z - closed.min.z, 14) * 1.6;
  for (const child of root.children) {
    const named = nameOf(child);
    if (!named) continue;
    // 開いたときに上がる高さ（mm）。箱は動かさない。基板と部品は少し、ふたは大きく、キーの頭とつまみは、ふたのさらに上へ
    const rise = named.kind === 'board' || named.kind === 'part' ? height * 0.55 : named.kind === 'lid' ? height * 1.25 : named.kind === 'keycap' || named.kind === 'knob' ? height * 1.7 : 0;
    if (rise > 0) lifted.push({ object: child, rise, base: child.position.z });
  }

  // 選んだ部品の印。部品と同じだけ上がる
  const marks = new Group();
  root.add(marks);
  const markColor = new Color(options.markColor);
  const markFill = new MeshBasicMaterial({
    color: markColor,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
  });
  const markEdge = new LineBasicMaterial({ color: markColor });
  const markRise = height * 0.55;
  // 目の置き方に使う大きさ（mm）：上から見た半分の対角、組んだ高さ、いちばん上がる物の高さ
  const footprint = Math.hypot(closed.max.x - closed.min.x, closed.max.y - closed.min.y) / 2;
  const closedHeight = closed.max.z - closed.min.z;
  const maxRise = Math.max(0, ...lifted.map((item) => item.rise));

  // 箱の側面に長い影を作る主光と、背面をかすめる光。材質も形も元のまま。
  const key = new DirectionalLight(0xffffff, 3.4);
  key.position.set(-1, 1.25, -0.42);
  key.castShadow = true;
  const spanM = (footprint + closedHeight + maxRise) / 1000;
  Object.assign(key.shadow.camera, { left: -spanM, right: spanM, top: spanM, bottom: -spanM, near: 0.6, far: 2.6 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.bias = -0.00013;
  key.shadow.normalBias = 0.00024;
  key.shadow.radius = 1.5;
  const rim = new DirectionalLight(0xe6edff, 2.3);
  rim.position.set(1.5, 0.3, -1);
  scene.add(key, rim);
  gltf.scene.traverse((object) => {
    if (object instanceof Mesh) object.castShadow = object.receiveShadow = true;
  });

  // 真ん中に置く。根の外の座標（m、Y が上）で、箱の中心を原点へ
  const pivot = new Group();
  scene.add(pivot);
  const world = new Box3().setFromObject(gltf.scene);
  const center = world.getCenter(new Vector3());
  gltf.scene.position.sub(center);
  pivot.add(gltf.scene);

  let across = START.across;
  let down = START.down;
  let zoomBy = 1;
  let open = options.exploded ? 1 : 0;
  let openTarget = open;
  let frame = 0;
  let intro = options.reduced || options.exploded ? 0 : 1;
  // 最初の回りこみを作ったか（試験が見る）
  canvas.dataset.intro = intro ? 'played' : 'none';
  let last = 0;
  let moving = false;

  const place = () => {
    // 開いた分だけ、見る所を上へ、目を遠くへ（開いた全体が、ちょうど入る所）
    const lift = (maxRise * open) / 2 / 1000;
    const radius = Math.hypot(footprint, (closedHeight + maxRise * open) / 2) / 1000;
    const tall = (camera.fov * Math.PI) / 360;
    const wide = Math.atan(Math.tan(tall) * camera.aspect);
    const distance = (radius / Math.sin(Math.min(tall, wide))) * (options.exploded ? 0.98 : 1.04) * zoomBy;
    // 最初の回りこみ：終わりへ向けて、ゆっくり止まる
    const a = ((across - intro * intro * 46) * Math.PI) / 180;
    const d = (down * Math.PI) / 180;
    camera.position.set(Math.sin(a) * Math.sin(d) * distance, lift + Math.cos(d) * distance, Math.cos(a) * Math.sin(d) * distance);
    camera.lookAt(0, lift, 0);
    // 展示では撮影した設計画に角度を合わせる。部品を調べる画面は水平のまま。
    if (options.exploded) camera.rotateZ(((-9 - 13 * open) * Math.PI) / 180);
    for (const item of lifted) item.object.position.z = item.base + item.rise * open;
    marks.position.z = markRise * open;
    canvas.dataset.turn = String(Math.round(across));
    canvas.dataset.open = open.toFixed(2);
  };

  // 動きは、描いた回数ではなく、たった時間で進める（描くのが遅い端末でも、同じ時間で終わる）
  const draw = (now: number) => {
    frame = 0;
    if (disposed) return;
    const passed = moving ? now - last : 16;
    last = now;
    let more = false;
    if (intro > 0) {
      intro = Math.max(0, intro - passed / 1000);
      more = intro > 0;
    }
    if (open !== openTarget) {
      renderer.shadowMap.needsUpdate = true;
      const next = options.reduced ? openTarget : open + (openTarget - open) * (1 - Math.exp(-passed / 120));
      open = Math.abs(openTarget - next) < 0.004 ? openTarget : next;
      more = more || open !== openTarget;
    }
    place();
    renderer.render(scene, camera);
    moving = more;
    if (more) ask();
  };
  const ask = () => {
    if (!frame && !disposed) frame = requestAnimationFrame(draw);
  };

  const resize = () => {
    const width = canvas.clientWidth;
    const high = canvas.clientHeight;
    if (!width || !high) return;
    renderer.setSize(width, high, false);
    camera.aspect = width / high;
    camera.updateProjectionMatrix();
    ask();
  };
  const watcher = new ResizeObserver(resize);
  watcher.observe(canvas);
  resize();

  // 指とマウス。横に引くと回り、縦に引くと傾く。タッチの縦の動きは、ページのスクロールに渡す（CSS の touch-action: pan-y）
  // 2本の指は、つまんで寄る、広げて離れる（指の間の長さの比で決める）。その間は、回さない、選ばない
  let held: { id: number; x: number; y: number; moved: number } | null = null;
  const fingers = new Map<number, { x: number; y: number }>();
  let spread = 0;
  const span = () => {
    const [a, b] = [...fingers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const onDown = (event: PointerEvent) => {
    // 引いている間、絵の外へ出ても追う。つかめない指（もう離れた、など）は、そのまま進める
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // つかめなくても、絵の上では動く
    }
    if (event.pointerType === 'touch') {
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (fingers.size === 2) {
        spread = span();
        if (held) held.moved = Infinity;
        return;
      }
      if (fingers.size > 2) return;
    }
    held = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      moved: 0,
    };
  };
  const onMove = (event: PointerEvent) => {
    if (fingers.has(event.pointerId)) {
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (fingers.size >= 2) {
        const now = span();
        if (spread > 0 && now > 0) {
          intro = 0;
          view.zoom(zoomBy * (spread / now) - zoomBy);
        }
        spread = now;
        return;
      }
    }
    if (!held || held.id !== event.pointerId) return;
    const dx = event.clientX - held.x;
    const dy = event.clientY - held.y;
    held.x = event.clientX;
    held.y = event.clientY;
    held.moved += Math.abs(dx) + Math.abs(dy);
    intro = 0;
    view.turn(-dx * 0.45, event.pointerType === 'touch' ? 0 : -dy * 0.35);
  };
  const ray = new Raycaster();
  const onUp = (event: PointerEvent) => {
    fingers.delete(event.pointerId);
    if (!held || held.id !== event.pointerId) return;
    const still = held.moved < 6;
    held = null;
    if (!still) return;
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(new Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1), camera);
    // いちばん手前に当たった物が部品なら、その部品。ふたや箱に当たったら、何も選ばない
    const hit = ray.intersectObject(gltf.scene, true)[0];
    let found: string | null = null;
    for (let object: Object3D | null = hit?.object ?? null; object && object !== root; object = object.parent) {
      if (pickable.includes(object)) found = nameOf(object)?.ref ?? null;
    }
    options.onPick(found);
  };
  const onCancel = (event: PointerEvent) => {
    fingers.delete(event.pointerId);
    held = null;
  };
  // PC：Ctrl を押しながらホイール（トラックパッドでは、つまむ動き）で寄る。ふつうのホイールは、ページのスクロールに渡す
  const onWheel = (event: WheelEvent) => {
    if (!event.ctrlKey) return;
    event.preventDefault();
    intro = 0;
    view.zoom(zoomBy * Math.exp(Math.max(-60, Math.min(60, event.deltaY)) * 0.01) - zoomBy);
  };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onCancel);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  const view: ShapeView = {
    setOpen(amount) {
      openTarget = Math.min(1, Math.max(0, amount));
      ask();
    },
    setMarked(refs) {
      for (const child of [...marks.children]) {
        marks.remove(child);
        (child as Mesh).geometry.dispose();
      }
      for (const ref of refs) {
        const box = partBoxes.get(ref);
        if (!box) continue;
        const size = box.getSize(new Vector3()).addScalar(0.8);
        const geometry = new BoxGeometry(size.x, size.y, size.z);
        const mid = box.getCenter(new Vector3());
        const fill = new Mesh(geometry, markFill);
        fill.position.copy(mid);
        fill.renderOrder = 2;
        const edge = new LineSegments(new EdgesGeometry(geometry), markEdge);
        edge.position.copy(mid);
        edge.renderOrder = 3;
        marks.add(fill, edge);
      }
      canvas.dataset.marked = String(marks.children.length / 2);
      ask();
    },
    turn(byAcross, byDown) {
      across = ((((across + byAcross + 180) % 360) + 360) % 360) - 180;
      down = Math.min(DOWN_MAX, Math.max(DOWN_MIN, down + byDown));
      ask();
    },
    zoom(step) {
      zoomBy = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoomBy + step));
      canvas.dataset.zoom = zoomBy.toFixed(2);
      ask();
    },
    reset() {
      across = START.across;
      down = START.down;
      zoomBy = 1;
      intro = 0;
      canvas.dataset.zoom = '1.00';
      ask();
    },
    dispose() {
      disposed = true;
      if (frame) cancelAnimationFrame(frame);
      watcher.disconnect();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onCancel);
      canvas.removeEventListener('wheel', onWheel);
      gltf.scene.traverse((object) => {
        const mesh = object as Mesh;
        if (!mesh.isMesh) return;
        mesh.geometry.dispose();
        for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) material.dispose();
      });
      key.shadow.dispose();
      markFill.dispose();
      markEdge.dispose();
      room.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };

  draw(performance.now());
  return view;
}
