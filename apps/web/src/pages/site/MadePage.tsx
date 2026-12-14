import { ChevronRight } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { BoardDrawing } from '../../components/made/BoardDrawing';
import { ShapeViewer } from '../../components/made/ShapeViewer';
import { SitePicture } from '../../components/SitePicture';
import { PANEL, PANEL_TITLE, SHEET, SWIPE, Tabs, WORK, WORK_TITLE } from '../../components/Work';
import { useCopy } from '../../hooks/useCopy';
import { usePageData } from '../../hooks/usePageData';
import { type MadeData, boardSize, fetchMadeData, groupParts, madeShapeUrl } from '../../lib/madeData';
import { MADE, madeOf, type MadeItem, type MadePicture } from '../../made';
import { MADE_FACTS } from '../../made.data';
import { NotFound } from '../NotFound';
import { Phrases, RenderNote } from './LandingPage';

const CRUMB = 'inline-flex h-11 items-center rounded-key text-body font-semibold text-site-fg-3 hover:text-site-fg hover:underline';
const VIEWPORT = 'relative aspect-[1200/832] w-full overflow-hidden rounded-picture';
/**
 * 見る所の箱。PC：左の列で、上の帯の下に残る。
 * モバイル：上の帯のすぐ下に残る。画面の幅いっぱいに地の色を敷き、上の帯のうしろ（箱の上）も地の色でふさぐ（下を流れる行が、帯のうしろに見えないように）。
 * 背の低い画面（横向きの電話）では残さない（一覧を見る場所がなくなるため）。
 */
const STAGE_STICKY =
  'relative z-20 -mx-6 min-w-0 bg-site-field px-6 pb-2 md:-mx-10 md:px-10 max-lg:[@media(min-height:700px)]:sticky max-lg:[@media(min-height:700px)]:top-[76px] max-lg:before:absolute max-lg:before:inset-x-0 max-lg:before:bottom-full max-lg:before:h-[76px] max-lg:before:bg-site-field lg:sticky lg:top-24 lg:z-auto lg:col-span-8 lg:mx-0 lg:self-start lg:bg-transparent lg:px-0 lg:pb-0';

/**
 * 設計の絵の1枚。出し方は、絵の地で決まる（src/made.ts の look）。
 * - melt：設計の面の上で、ふちを溶かす。地が面より少し明るい絵は、面より暗い所だけを重ねて、地を面の色に揃える。
 * - photo：地に濃淡がある絵。角の丸い写真の形。
 * - dark：明かりを点けた絵。暗い舞台の上で、ふちを溶かし、舞台より明るい所だけを重ねる。
 */
export function Picture({ picture, alt, sizes, eager = false }: { picture: MadePicture; alt: string; sizes: string; eager?: boolean }) {
  if (picture.look === 'photo') return <SitePicture name={picture.name} alt={alt} sizes={sizes} eager={eager} />;
  return (
    <div className={picture.look === 'dark' ? 'mix-blend-lighten' : 'mix-blend-darken'}>
      <SitePicture name={picture.name} alt={alt} sizes={sizes} eager={eager} melt />
    </div>
  );
}

const coverOf = (item: MadeItem): MadePicture => item.pictures.find((picture) => picture.name === item.cover) ?? item.pictures[0];

/**
 * 作られた物の一覧（DESIGN003。形は DESIGN004 の「作業の形」）。最初の画面から、物を並べる。
 * 1件ごとに、設計の絵と、呼び名と、設計の出力から分かる数（基板の大きさ、部品の数、絵の枚数）。押すと、1件のページへ。
 */
export function MadePage() {
  const copy = useCopy();
  const text = copy.site.made;
  useEffect(() => {
    document.title = text.pageTitle;
  }, [text.pageTitle]);

  return (
    <div data-made-page data-work className={WORK}>
      <h1 className={WORK_TITLE}>
        <Phrases phrases={copy.site.landing.made.title} />
      </h1>
      <p className="mt-2 max-w-[35em] text-read text-site-fg-3">{text.lead}</p>
      <ul className="mt-6 grid gap-x-6 gap-y-8 sm:grid-cols-2 md:mt-8">
        {MADE.map((item, index) => {
          const cover = coverOf(item);
          const name = text.items[item.slug].name;
          const facts = MADE_FACTS[item.slug];
          return (
            <li key={item.slug} data-made-card={item.slug}>
              <Link to={`/made/${item.slug}`} reloadDocument className="group block rounded-picture">
                <div className="press overflow-hidden rounded-picture bg-site-studio">
                  <Picture picture={cover} alt={text.alt(name, text.views[cover.view])} sizes="(min-width: 1280px) 548px, (min-width: 640px) 46vw, 100vw" eager={index < 2} />
                </div>
                <span className="mt-4 block text-title font-bold text-site-fg group-hover:underline">{name}</span>
                <span data-made-facts className="mt-1 block text-body text-site-fg-3">
                  {text.facts(boardSize(facts.board), facts.parts, item.pictures.length)}
                </span>
                {item.behind && (
                  <span data-made-behind className="mt-1 block text-small text-site-fg-2">
                    {text.behindShort}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
      <RenderNote className="mt-8 text-site-fg-3">{copy.site.landing.made.note}</RenderNote>
    </div>
  );
}

type View = 'shape' | 'board' | 'pictures';
const VIEWS: readonly View[] = ['shape', 'board', 'pictures'];

/**
 * 作られた物の1件（DESIGN003。DESIGN004 で、中を見られる形にした）。
 * 見る所（形：回して開ける立体。基板：表の面の図。絵：設計の絵）と、大きさと、部品の一覧。
 * - PC（1024px から）：左に見る所（スクロールしても残る）、右に大きさと部品。
 * - モバイル：見る所が上に残り、その下で、大きさと部品（幅いっぱいの行）が流れる。部品を選ぶと、上の形に印が付くのが、そのまま見える。
 * 部品を選ぶと、形と図の上に印が付く。形や図の上の部品を押しても、一覧で分かる。
 * 載せるのは、設計の道具の出力から分かることだけ。値段、作った数、できた日、メーカーの名前、型番、話は書かない。
 */
export function MadeItemPage() {
  const copy = useCopy();
  const text = copy.site.made;
  const page = usePageData();
  const item = page?.kind === 'made-item' ? madeOf(page.slug) : undefined;
  const slug = item?.slug;
  const title = item ? text.itemTitle(text.items[item.slug].name) : null;
  const [view, setView] = useState<View>('shape');
  const [seenShape, setSeenShape] = useState(true);
  const [loadShape, setLoadShape] = useState(false);
  const [data, setData] = useState<MadeData | null | 'failed'>(null);
  const [markedKey, setMarkedKey] = useState<string | null>(null);
  const [shown, setShown] = useState(0);

  useEffect(() => {
    if (title) document.title = title;
  }, [title]);
  // 住所の # で、見る所を選べる（/made/lamp#board）。形を見ないで開いたときは、形の仕組みを読まない（# を見てから、読むかを決める）
  useEffect(() => {
    const asked = window.location.hash.slice(1) as View;
    if (VIEWS.includes(asked) && asked !== 'shape') {
      setView(asked);
      setSeenShape(false);
    } else setLoadShape(true);
  }, []);
  useEffect(() => {
    if (!slug) return;
    let current = true;
    fetchMadeData(slug)
      .then((answer) => current && setData(answer ?? 'failed'))
      .catch(() => current && setData('failed'));
    return () => {
      current = false;
    };
  }, [slug]);

  const loaded = data !== null && data !== 'failed' ? data : null;
  const groups = useMemo(() => (loaded ? groupParts(loaded.parts) : []), [loaded]);
  const marked = useMemo(() => groups.find((group) => group.key === markedKey)?.refs ?? [], [groups, markedKey]);
  if (!item) return <NotFound />;

  const name = text.items[item.slug].name;
  const facts = MADE_FACTS[item.slug];
  const alt = (picture: MadePicture) => text.alt(name, text.views[picture.view]);
  const cover = coverOf(item);
  const picture = item.pictures[shown] ?? cover;
  const choose = (next: View) => {
    setView(next);
    if (next === 'shape') {
      setSeenShape(true);
      setLoadShape(true);
    }
    window.history.replaceState(window.history.state, '', next === 'shape' ? window.location.pathname + window.location.search : `#${next}`);
  };
  // 形や図の上で部品を押した。その部品の行を選ぶ（何もない所なら、選ぶのをやめる）
  const pick = (ref: string | null) => setMarkedKey(ref === null ? null : (groups.find((group) => group.refs.includes(ref))?.key ?? null));
  const mark = (key: string) => {
    setMarkedKey((now) => (now === key ? null : key));
    // 絵には印を付けられない。図に移って見せる
    if (view === 'pictures') choose('board');
  };

  return (
    <div data-made-item={item.slug} data-work className={WORK}>
      {/* 題は、上に残る見る所より手前（モバイルで、スクロールすると、上の帯の下へ消える） */}
      <nav aria-label={text.crumb} className="relative z-[21] flex items-center gap-1 text-site-fg-3">
        <Link to="/made" reloadDocument data-made-back className={CRUMB}>
          {text.crumb}
        </Link>
        <ChevronRight aria-hidden="true" size={16} />
      </nav>
      <h1 className={`${WORK_TITLE} relative z-[21]`}>{name}</h1>

      <div className="mt-4 md:mt-6 lg:grid lg:grid-cols-12 lg:gap-6">
        {/* 見る所は、部品の一覧をスクロールしても残る。モバイルでは、上の帯のすぐ下に残り、うしろを地の色でふさぐ（背の低い画面では、残さない） */}
        <div data-made-stage className={STAGE_STICKY}>
          <Tabs
            id="made"
            fill
            label={text.tabs.label}
            value={view}
            onChange={choose}
            tabs={[
              { key: 'shape', label: text.tabs.shape },
              { key: 'board', label: text.tabs.board },
              { key: 'pictures', label: text.tabs.pictures },
            ]}
          />
          <div id="made-panel" role="tabpanel" aria-labelledby={`made-tab-${view}`} data-made-view={view} className="mt-4">
            {/* 形：一度見たら、ほかの所へ移っても残す（描く仕組みを作り直さない） */}
            {seenShape && (
              <div hidden={view !== 'shape'}>
                <ShapeViewer
                  url={madeShapeUrl(item.slug)}
                  name={name}
                  load={loadShape}
                  marked={marked}
                  onPick={pick}
                  note={item.behind ? text.behindShort : undefined}
                  poster={
                    <div data-made-cover>
                      <Picture picture={cover} alt={alt(cover)} sizes="(min-width: 1280px) 730px, (min-width: 1024px) 64vw, 100vw" eager />
                    </div>
                  }
                />
              </div>
            )}
            {view === 'board' && (
              <div>
                <div data-made-board aria-busy={data === null} className={`${VIEWPORT} bg-site-studio p-4 md:p-8`}>
                  {loaded && <BoardDrawing data={loaded} label={text.board.label(name)} marked={marked} onPick={pick} />}
                </div>
                <p role={data === 'failed' ? 'alert' : undefined} className="mt-4 min-h-5 text-body text-site-fg-3">
                  {data === 'failed' ? text.parts.failed : text.board.note}
                </p>
              </div>
            )}
            {view === 'pictures' && (
              <div>
                <div data-made-picture={picture.name} className={`${VIEWPORT} ${picture.look === 'dark' ? 'bg-site-stage' : 'bg-site-studio'}`}>
                  <Picture key={picture.name} picture={picture} alt={alt(picture)} sizes="(min-width: 1280px) 730px, (min-width: 1024px) 64vw, 100vw" eager />
                </div>
                <ul data-made-views className="mt-4 flex gap-3 overflow-x-auto pb-1">
                  {item.pictures.map((one, index) => (
                    <li key={one.name} className="shrink-0">
                      <button type="button" aria-pressed={index === shown} onClick={() => setShown(index)} className={`press block w-28 rounded-control p-1 text-left ${index === shown ? 'bg-site-fg text-site-bg' : 'bg-site-key text-site-fg'}`}>
                        <span className={`block overflow-hidden rounded-key ${one.look === 'dark' ? 'bg-site-stage' : 'bg-site-studio'}`}>
                          <img src={`/site/${one.name}-480.webp`} alt="" width={1200} height={832} loading="lazy" decoding="async" className="block h-auto w-full" />
                        </span>
                        <span className="block truncate px-1 py-1 text-small font-semibold">{text.views[one.view]}</span>
                      </button>
                    </li>
                  ))}
                </ul>
                <RenderNote className="mt-3 text-site-fg-3">{copy.site.landing.made.note}</RenderNote>
                {item.behind && (
                  <p data-made-behind className="mt-1 text-body text-site-fg-3">
                    {text.behind}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        <aside className="mt-3 min-w-0 lg:col-span-4 lg:mt-0">
          {/* 大きさ。モバイル：3つを横に並べた1行。PC：板の中の行 */}
          <section data-made-size className={`${PANEL} p-4 lg:p-6`}>
            <h2 className={`${PANEL_TITLE} max-lg:sr-only`}>{text.size.title}</h2>
            <dl className="grid grid-cols-[1.5fr_1fr_1fr] gap-2 text-body whitespace-nowrap lg:mt-3 lg:block">
              {[
                [text.size.board, boardSize(facts.board)],
                [text.size.thickness, `${facts.board.t} mm`],
                [text.size.layers, text.size.layerCount(facts.board.layers)],
              ].map(([label, value]) => (
                <div key={label} className="text-center lg:flex lg:items-baseline lg:justify-between lg:gap-4 lg:border-t lg:border-site-line-2 lg:py-3 lg:text-left lg:first:border-t-0">
                  <dt className="text-small text-site-fg-3 lg:text-body">{label}</dt>
                  <dd className="font-semibold text-site-fg tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section data-made-parts aria-busy={data === null} className={`${SHEET} mt-6 py-5 lg:p-6`}>
            <h2 className={`${PANEL_TITLE} flex items-baseline justify-between gap-4`}>
              {text.parts.title}
              <span className="text-body font-normal text-site-fg-3">{text.parts.count(facts.parts)}</span>
            </h2>
            {data === 'failed' ? (
              <p role="alert" className="mt-3 text-body text-site-fg-3">
                {text.parts.failed}
              </p>
            ) : (
              // 読みこむ前から、行の数だけ場所を取る（届いても、下が動かないように）
              <ul className="-mx-3 mt-3" style={{ minHeight: facts.groups * 48 }}>
                {groups.map((group) => {
                  const on = group.key === markedKey;
                  return (
                    <li key={group.key}>
                      <button
                        type="button"
                        data-part-group={group.key}
                        aria-pressed={on}
                        onClick={() => mark(group.key)}
                        className={`press block min-h-12 w-full rounded-control px-3 py-3 text-left text-body ${on ? 'bg-site-fg text-site-bg' : 'text-site-fg hover:bg-site-hover'}`}
                      >
                        <span className="flex items-baseline justify-between gap-4">
                          <span className="min-w-0">
                            <span className="font-semibold">{text.parts.kinds[group.kind]}</span>
                            {group.value && <span className="ml-2 tabular-nums">{group.value}</span>}
                          </span>
                          <span className="shrink-0 tabular-nums">{text.parts.count(group.refs.length)}</span>
                        </span>
                        {on && (
                          <span data-part-refs className="mt-1 block text-small">
                            {text.parts.refs} {group.refs.join(' ')}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </aside>
      </div>

      <section data-made-others className="mt-12 md:mt-16">
        <h2 className={PANEL_TITLE}>{text.others}</h2>
        <ul className={`${SWIPE} mt-4 lg:grid lg:grid-cols-3 lg:gap-6`}>
          {MADE.filter((other) => other.slug !== item.slug).map((other) => {
            const otherCover = coverOf(other);
            const otherName = text.items[other.slug].name;
            return (
              <li key={other.slug} className="w-[62%] max-w-[260px] shrink-0 snap-start lg:w-auto lg:max-w-none">
                <Link to={`/made/${other.slug}`} reloadDocument className="group block rounded-card">
                  <span className={`block overflow-hidden rounded-card ${otherCover.look === 'dark' ? 'bg-site-stage' : 'bg-site-studio'}`}>
                    <img src={`/site/${otherCover.name}-480.webp`} alt="" width={1200} height={832} loading="lazy" decoding="async" className="block h-auto w-full" />
                  </span>
                  <span className="mt-2 block text-body font-semibold text-site-fg group-hover:underline">{otherName}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
