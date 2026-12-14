/** 新しいサイトの絵（DESIGN001）。設計の道具が出した絵を、scripts/make-design-images.mjs が切って縮めた物だけ。 */
export type SitePictureName =
  | 'macropad4-exploded'
  | 'macropad4'
  | 'knob'
  | 'lamp'
  | 'light3-lit'
  | 'board'
  | 'assembly'
  // 作られた物の1件のページの、ほかの向きの絵（DESIGN003）
  | 'macropad4-top'
  | 'knob-exploded'
  | 'knob-top'
  | 'lamp-lit'
  | 'lamp-exploded'
  | 'light3';

const WIDTHS = [480, 800, 1200] as const;
/** 元の絵の形（幅と高さ）。先に場所を取り、読み込みで画面が動かないようにする。 */
const WIDTH = 1200;
const HEIGHT = 832;

/**
 * 絵。幅ごとの大きさを出し、最初の画面の外の絵は遅れて読む。eager は、最初の画面の主役の絵だけ。
 * melt は、絵のふちを地に溶かす出し方（DESIGN002。index.css の melt）。絵の地と近い色の面（暗い舞台、site-studio）の上で使う。
 * 絵のファイルは変えない。melt でないときは、角の丸い箱で出す。
 */
export function SitePicture({ name, alt, sizes, eager = false, melt = false, className = '' }: { name: SitePictureName; alt: string; sizes: string; eager?: boolean; melt?: boolean; className?: string }) {
  return (
    <img
      src={`/site/${name}-800.webp`}
      srcSet={WIDTHS.map((width) => `/site/${name}-${width}.webp ${width}w`).join(', ')}
      sizes={sizes}
      width={WIDTH}
      height={HEIGHT}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      fetchPriority={eager ? 'high' : undefined}
      className={`block h-auto w-full ${melt ? 'melt' : 'rounded-picture bg-site-studio'} ${className}`}
    />
  );
}
