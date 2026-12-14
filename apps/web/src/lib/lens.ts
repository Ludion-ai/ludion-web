// うしろが曲がって見えるガラス（屈折。DESIGN003）。
// ガラスのふちで、うしろの絵を内側へずらす（レンズのふち）。まん中は、ずらさない。
// - 効くのは、うしろの絵に SVG のフィルターを掛けられるブラウザ（Chromium）だけ。ほかのブラウザでは何もしない（index.css のぼかしのガラスのまま）。
//   CSS の書き方は、どのブラウザも受け取るが、描くのは Chromium だけ。受け取ったのに描かないと、ぼかしまで消えるので、ブラウザの種類で分ける。
// - 透けを減らす設定では、何もしない。
// - ずらす量の地図は、その場で描く（外へは何も読みに行かない）。数だけで作り、サイトの色は使わない。

const NS = 'http://www.w3.org/2000/svg';
/** 地図を描く広さの上限（px²）。上の帯とドックと書く欄は、これより小さい。 */
const MAX_AREA = 400_000;

let host: SVGSVGElement | null = null;
let serial = 0;

export function lensSupported(): boolean {
  if (typeof navigator === 'undefined' || typeof matchMedia === 'undefined') return false;
  const brands = (navigator as Navigator & { userAgentData?: { brands?: { brand: string }[] } }).userAgentData?.brands;
  if (!brands?.some((entry) => entry.brand === 'Chromium')) return false;
  return !matchMedia('(prefers-reduced-transparency: reduce)').matches;
}

/**
 * ずらす量の地図。赤が横、緑が縦。128 は「ずらさない」。
 * 角の丸い四角の、ふちから bezel px の帯だけを、ふちの向きへずらす（ふちに近いほど強く）。
 */
function lensMap(width: number, height: number, radius: number, bezel: number): string | null {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return null;
  const image = context.createImageData(width, height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const px = x + 0.5;
      const py = y + 0.5;
      // 角では、角の円の中心からの向き。まっすぐな所では、近い辺の向き
      const cx = Math.min(Math.max(px, radius), width - radius);
      const cy = Math.min(Math.max(py, radius), height - radius);
      const dx = px - cx;
      const dy = py - cy;
      const length = Math.hypot(dx, dy);
      let distance: number;
      let nx = 0;
      let ny = 0;
      if (length > 0) {
        distance = radius - length;
        nx = dx / length;
        ny = dy / length;
      } else {
        const left = px;
        const right = width - px;
        const top = py;
        const bottom = height - py;
        distance = Math.min(left, right, top, bottom);
        if (distance === left) nx = -1;
        else if (distance === right) nx = 1;
        else if (distance === top) ny = -1;
        else ny = 1;
      }
      const near = distance >= 0 && distance < bezel ? (1 - distance / bezel) ** 2 : 0;
      const at = (y * width + x) * 4;
      image.data[at] = 128 + nx * near * 127;
      image.data[at + 1] = 128 + ny * near * 127;
      image.data[at + 2] = 128;
      image.data[at + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  return canvas.toDataURL('image/png');
}

export interface LensOptions {
  /** ふちの帯の幅（px） */
  bezel?: number;
  /** ずらす強さ（px） */
  scale?: number;
  /** うしろを、少しだけぼかす（px）。字の読みやすさのため */
  blur?: number;
}

/**
 * 要素を、うしろが曲がって見えるガラスにする。片付けの関数を返す。効かないブラウザでは、何もしない関数を返す。
 * 要素の大きさが変わったら、地図を描き直す。
 */
export function attachLens(element: HTMLElement, { bezel = 16, scale = 36, blur = 3 }: LensOptions = {}): () => void {
  if (!lensSupported() || typeof ResizeObserver === 'undefined') return () => undefined;
  if (!host) {
    host = document.createElementNS(NS, 'svg');
    host.setAttribute('aria-hidden', 'true');
    host.setAttribute('width', '0');
    host.setAttribute('height', '0');
    host.style.position = 'absolute';
    document.body.appendChild(host);
  }
  serial += 1;
  const id = `ld-lens-${serial}`;
  const filter = document.createElementNS(NS, 'filter');
  filter.setAttribute('id', id);
  filter.setAttribute('filterUnits', 'userSpaceOnUse');
  filter.setAttribute('primitiveUnits', 'userSpaceOnUse');
  filter.setAttribute('color-interpolation-filters', 'sRGB');
  host.appendChild(filter);
  const before = element.style.backdropFilter;
  let drawn = '';
  let frame = 0;

  const draw = () => {
    frame = 0;
    const width = element.offsetWidth;
    const height = element.offsetHeight;
    const key = `${width}x${height}`;
    if (key === drawn) return;
    drawn = key;
    const map = width > 0 && height > 0 && width * height <= MAX_AREA ? lensMap(width, height, Math.min(Number.parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0, width / 2, height / 2), bezel) : null;
    if (!map) {
      element.style.backdropFilter = before;
      element.removeAttribute('data-lens');
      return;
    }
    filter.setAttribute('x', '0');
    filter.setAttribute('y', '0');
    filter.setAttribute('width', String(width));
    filter.setAttribute('height', String(height));
    filter.replaceChildren();
    const image = document.createElementNS(NS, 'feImage');
    image.setAttribute('href', map);
    image.setAttribute('x', '0');
    image.setAttribute('y', '0');
    image.setAttribute('width', String(width));
    image.setAttribute('height', String(height));
    image.setAttribute('preserveAspectRatio', 'none');
    image.setAttribute('result', 'map');
    const soften = document.createElementNS(NS, 'feGaussianBlur');
    soften.setAttribute('in', 'SourceGraphic');
    soften.setAttribute('stdDeviation', String(blur));
    soften.setAttribute('result', 'soft');
    const bend = document.createElementNS(NS, 'feDisplacementMap');
    bend.setAttribute('in', 'soft');
    bend.setAttribute('in2', 'map');
    bend.setAttribute('scale', String(-scale));
    bend.setAttribute('xChannelSelector', 'R');
    bend.setAttribute('yChannelSelector', 'G');
    filter.append(image, soften, bend);
    element.style.backdropFilter = `url(#${id}) saturate(180%)`;
    element.setAttribute('data-lens', 'on');
  };

  const observer = new ResizeObserver(() => {
    if (!frame) frame = requestAnimationFrame(draw);
  });
  observer.observe(element);
  draw();

  return () => {
    observer.disconnect();
    if (frame) cancelAnimationFrame(frame);
    filter.remove();
    element.style.backdropFilter = before;
    element.removeAttribute('data-lens');
  };
}
