import { Minus, Plus, RotateCcw, RotateCw, Undo2 } from 'lucide-react';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { useCopy } from '../../hooks/useCopy';
import type { ShapeView } from '../../lib/shape3d';

const ROUND_BUTTON = 'press grid size-11 shrink-0 place-items-center rounded-full bg-site-key text-site-fg hover:bg-site-line-2 disabled:opacity-40';

/**
 * 立体の形（DESIGN004）。設計の道具が出した形を、回して、開いて見る。
 * - 描く仕組み（three と lib/shape3d）は、ここが載ったときにだけ読む。読むまでと、描けない端末では、下に置いた設計の絵（poster）が見える。
 * - 指とマウスは、絵の上を引く。2本の指でつまむと寄る（PC は Ctrl とホイール）。キーボードは、ボタンと「開く」のつまみ。
 * - PC：動かす所は、絵の下に並べる。モバイル：絵の上に重ねる（開くつまみと、戻すボタン）。回す、寄るボタンは、指でできるので見せず、
 *   キーボードで来たときにだけ出す（読み上げには、いつも出る）。
 * - note は、描けていない間（下の絵が見えている間）にだけ出す文（絵が前の版の物、など）。
 * - 選んだ部品（marked）には印が付く。部品が箱の中に隠れているときは、開いて見せる。
 */
export function ShapeViewer({ url, name, load, marked, onPick, poster, note, hint, selection, exploded = false }: { url: string; name: string; load: boolean; marked: readonly string[]; onPick: (ref: string | null) => void; poster: ReactNode; note?: string; hint?: string; selection?: string; exploded?: boolean }) {
  const text = useCopy().site.made.shape;
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<ShapeView | null>(null);
  const pick = useRef(onPick);
  pick.current = onPick;
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [open, setOpen] = useState(exploded ? 100 : 0);
  const sliderId = useId();

  useEffect(() => {
    const target = canvas.current;
    // load になるまでは、読まない（住所の # で、ほかの見る所から開いたときに、読まずに済ませる）
    if (!target || !load) return;
    let gone = false;
    let made: ShapeView | null = null;
    import('../../lib/shape3d')
      .then((module) =>
        module.openShape(target, {
          url,
          exploded,
          // 印の色は、CSS の値（site-mark）から読む
          markColor: getComputedStyle(target).color,
          reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
          onPick: (ref) => pick.current(ref),
        }),
      )
      .then((result) => {
        if (gone) {
          result.dispose();
          return;
        }
        made = result;
        view.current = result;
        setStatus('ready');
      })
      .catch(() => {
        if (!gone) setStatus('failed');
      });
    return () => {
      gone = true;
      view.current = null;
      made?.dispose();
    };
  }, [url, load, exploded]);

  useEffect(() => {
    if (status !== 'ready') return;
    view.current?.setMarked(marked);
    // 部品は箱の中にある。選んだら、開いて見せる
    if (marked.length > 0) setOpen((now) => (now < 60 ? 100 : now));
  }, [marked, status]);

  useEffect(() => {
    if (status === 'ready') view.current?.setOpen(open / 100);
  }, [open, status]);

  const ready = status === 'ready';
  return (
    <div data-shape={status}>
      <div className="relative">
        <div data-shape-surface className="relative aspect-[1200/832] w-full overflow-hidden rounded-picture bg-site-studio">
          <div aria-hidden={ready} className={ready ? 'invisible' : ''}>
            {poster}
          </div>
          <canvas ref={canvas} role="img" aria-label={text.label(name)} className={`absolute inset-0 size-full cursor-grab touch-pan-y text-site-mark active:cursor-grabbing ${ready ? '' : 'invisible'}`} />
        </div>
        {/* 動かす所。描けない端末では、押せない形のまま場所を取る（下が動かないように） */}
        <div
          data-shape-controls
          className="glass-light absolute inset-x-3 bottom-3 flex items-center gap-2 rounded-chip py-1 pr-1 pl-4 lg:static lg:mt-4 lg:flex-wrap lg:gap-x-6 lg:gap-y-3 lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none lg:backdrop-filter-none"
        >
          <div className="flex min-w-0 flex-1 items-center gap-3 lg:min-w-[220px]">
            <label htmlFor={sliderId} className="shrink-0 text-body font-semibold text-site-fg">
              {text.open}
            </label>
            <input id={sliderId} data-shape-open type="range" min={0} max={100} step={10} value={open} disabled={!ready} onChange={(event) => setOpen(Number(event.target.value))} className="h-11 min-w-0 flex-1 accent-site-fg disabled:opacity-40" />
          </div>
          <div
            data-shape-keys
            className="flex items-center gap-2 max-lg:pointer-events-none max-lg:absolute max-lg:right-0 max-lg:bottom-14 max-lg:rounded-chip max-lg:bg-site-bg max-lg:p-1 max-lg:opacity-0 max-lg:shadow-card max-lg:focus-within:pointer-events-auto max-lg:focus-within:opacity-100"
          >
            <button type="button" data-shape-left aria-label={text.left} disabled={!ready} onClick={() => view.current?.turn(-30, 0)} className={ROUND_BUTTON}>
              <RotateCcw aria-hidden="true" size={18} />
            </button>
            <button type="button" data-shape-right aria-label={text.right} disabled={!ready} onClick={() => view.current?.turn(30, 0)} className={ROUND_BUTTON}>
              <RotateCw aria-hidden="true" size={18} />
            </button>
            <button type="button" data-shape-nearer aria-label={text.nearer} disabled={!ready} onClick={() => view.current?.zoom(-0.2)} className={ROUND_BUTTON}>
              <Plus aria-hidden="true" size={18} />
            </button>
            <button type="button" data-shape-farther aria-label={text.farther} disabled={!ready} onClick={() => view.current?.zoom(0.2)} className={ROUND_BUTTON}>
              <Minus aria-hidden="true" size={18} />
            </button>
          </div>
          <button
            type="button"
            data-shape-reset
            aria-label={text.reset}
            disabled={!ready}
            onClick={() => {
              view.current?.reset();
              setOpen(exploded ? 100 : 0);
              if (marked.length) onPick(null);
            }}
            className={ROUND_BUTTON}
          >
            <Undo2 aria-hidden="true" size={18} />
          </button>
        </div>
      </div>
      {/* 使い方は、PC と、指で、別の文（両方を置き、幅で出し分ける。読み上げには、見えている方だけが出る） */}
      <p role="status" className="mt-2 min-h-5 text-small text-site-fg-3 lg:text-body">
        {status === 'failed' ? (
          text.failed
        ) : status === 'loading' ? (
          text.loading
        ) : selection ? (
          <span data-selected-part className="font-semibold">{selection}</span>
        ) : (
          <>
            <span className="lg:hidden">{text.hintTouch}</span>
            <span className="hidden lg:inline">{hint ?? text.hint}</span>
          </>
        )}
        {!ready && note ? ` ${note}` : ''}
      </p>
    </div>
  );
}
