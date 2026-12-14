import type { MadeData } from '../../lib/madeData';

/** 基板のまわりの空き（mm）。 */
const PAD = 2;

/**
 * 基板の図（DESIGN004）。設計の道具が出した、表の面の銅、白い字、穴を、そのままの座標（mm）で描く。形は描き直さない。
 * 部品の所を押すと、その部品を選ぶ。選んだ部品には、印の枠が付く。キーボードでは、横の部品の一覧から選ぶ（図の中の箱は、指とマウスのための物）。
 */
export function BoardDrawing({ data, label, marked, onPick }: { data: MadeData; label: string; marked: readonly string[]; onPick: (ref: string | null) => void }) {
  const [x, y, w, h] = data.view;
  return (
    <svg data-board viewBox={`${x - PAD} ${y - PAD} ${w + PAD * 2} ${h + PAD * 2}`} role="img" aria-label={label} className="block size-full" onClick={() => onPick(null)}>
      <path d={data.draw.outline} className="fill-site-board" />
      {data.draw.traces.map((trace) => (
        <path key={trace.w} d={trace.d} strokeWidth={trace.w} strokeLinecap="round" className="fill-none stroke-site-board-trace" />
      ))}
      <path d={data.draw.pads} className="fill-site-board-pad" />
      {data.draw.silk.map((line) => (
        <path key={line.w} d={line.d} strokeWidth={line.w} strokeLinecap="round" className="fill-none stroke-site-board-silk" />
      ))}
      {/* 穴は、うしろの面の色で抜く。長い穴は、太い線で */}
      {data.draw.holes.map(([cx, cy, d, x2, y2], index) =>
        x2 === undefined ? <circle key={index} cx={cx} cy={cy} r={d / 2} className="fill-site-studio" /> : <line key={index} x1={cx} y1={cy} x2={x2} y2={y2} strokeWidth={d} strokeLinecap="round" className="stroke-site-studio" />,
      )}
      {data.parts.map((part) => {
        const on = marked.includes(part.ref);
        return (
          <rect
            key={part.ref}
            data-board-part={part.ref}
            data-marked={on ? '' : undefined}
            x={part.box[0] - 0.3}
            y={part.box[1] - 0.3}
            width={part.box[2] + 0.6}
            height={part.box[3] + 0.6}
            rx={0.4}
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
            className={`cursor-pointer ${on ? 'fill-site-mark/25 stroke-site-mark' : 'fill-transparent stroke-transparent hover:stroke-site-mark'}`}
            onClick={(event) => {
              event.stopPropagation();
              onPick(part.ref);
            }}
          />
        );
      })}
    </svg>
  );
}
