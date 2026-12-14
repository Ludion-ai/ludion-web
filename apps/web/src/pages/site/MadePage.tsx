import { ArrowLeft, ArrowUpRight, CircuitBoard } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { BoardDrawing } from '../../components/made/BoardDrawing';
import { StudioImage } from '../../components/made/StudioImage';
import { ShapeViewer } from '../../components/made/ShapeViewer';
import { SitePicture } from '../../components/SitePicture';
import { PANEL_TITLE, SWIPE, Tabs, WORK, WORK_TITLE } from '../../components/Work';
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

/** 現行の立体から撮った2つの見方。4件をまとめて切り替え、基板の実寸も比べられる。 */
export function MadePage() {
  const copy = useCopy();
  const text = copy.site.made;
  const [angle, setAngle] = useState<'closed' | 'exploded'>('closed');
  useEffect(() => {
    document.title = text.pageTitle;
  }, [text.pageTitle]);

  return (
    <div data-made-page data-work className={WORK}>
      <div className="design-switch">
        <div>
          <h1 className={WORK_TITLE}>
            <Phrases phrases={copy.site.landing.made.title} />
          </h1>
          <p className="mt-2 text-body text-site-fg-3">{text.lead}</p>
        </div>
        <Tabs
          id="designs"
          label={text.tabs.label}
          tabs={[{ key: 'closed', label: text.views.closed }, { key: 'exploded', label: text.views.exploded }]}
          value={angle}
          onChange={setAngle}
          fill
        />
      </div>
      <div role="tabpanel" id="designs-panel" aria-labelledby={`designs-tab-${angle}`}>
        <ul className="design-grid">
          {MADE.map(({ slug }, i) => {
            const name = text.items[slug].name;
            const facts = MADE_FACTS[slug];
            return (
              <li key={slug} data-made-card={slug}>
                <Link to={`/made/${slug}`} reloadDocument className="design-object group">
                  <span>
                    <StudioImage slug={slug} open={angle === 'exploded'} sizes="(min-width: 1024px) 23vw, (max-width: 500px) 38vw, 208px" priority={i < 2} />
                  </span>
                  <h2 className="group-hover:underline">{name}<ArrowUpRight aria-hidden="true" size={18} /></h2>
                </Link>
                <dl data-made-facts>
                  <div>
                    <dt>{text.size.board}</dt>
                    <dd>{boardSize(facts.board)}</dd>
                  </div>
                  <div>
                    <dt>{text.parts.title}</dt>
                    <dd>{text.parts.count(facts.parts)}</dd>
                  </div>
                </dl>
                <Link to={`/made/${slug}#board`} reloadDocument className="studio-more">
                  <CircuitBoard aria-hidden="true" size={16} />{copy.site.studio.board}<span className="sr-only">（{name}）</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
      <RenderNote className="mt-6 text-center text-site-fg-3">{copy.site.landing.made.note}</RenderNote>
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
    const follow = () => {
      const hash = window.location.hash.slice(1) as View;
      const next = VIEWS.includes(hash) ? hash : 'shape';
      setView(next);
      if (next === 'shape') {
        setLoadShape(true);
        setSeenShape(true);
      }
      return next;
    };
    if (follow() !== 'shape') setSeenShape(false);
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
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
  const current = groups.find((group) => group.key === markedKey);
  const marked = useMemo(() => current?.refs ?? [], [current]);
  const selection = current ? [text.parts.kinds[current.kind], current.value, text.parts.count(marked.length)].filter(Boolean).join(' · ') : undefined;
  if (!item) return <NotFound />;

  const name = text.items[item.slug].name;
  const facts = MADE_FACTS[item.slug];
  const alt = (picture: MadePicture) => text.alt(name, text.views[picture.view]);
  const picture = item.pictures[shown] ?? coverOf(item);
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
          <ArrowLeft aria-hidden="true" size={16} className="mr-2" />{text.crumb}
        </Link>
      </nav>
      <h1 className={`${WORK_TITLE} relative z-[21]`}>{name}</h1>

      <div className="design-bench">
        {/* 見る所は、部品の一覧をスクロールしても残る。モバイルでは、上の帯のすぐ下に残り、うしろを地の色でふさぐ（背の低い画面では、残さない） */}
        <div data-made-stage>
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
                  note={copy.site.landing.made.note}
                  selection={selection}
                  poster={
                    <div data-made-cover>
                      <StudioImage slug={item.slug} sizes="(min-width: 1024px) 45vw, 85vw" priority />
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
                  {data === 'failed' ? text.parts.failed : selection ?? text.board.note}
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

        <aside>
          <section data-made-size>
            <h2 className={PANEL_TITLE}>{text.size.title}</h2>
            <dl>
              {[
                [copy.site.studio.outside, `${facts.outer.join(' × ')} mm`],
                [text.size.board, boardSize(facts.board)],
                [text.size.thickness, `${facts.board.t} mm`],
                [text.size.layers, text.size.layerCount(facts.board.layers)],
              ].map(([label, value]) => (
                <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <dt className="text-small text-site-fg-3 lg:text-body">{label}</dt>
                  <dd className="font-semibold text-site-fg tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-small text-site-fg-3">{copy.site.studio.outsideHint}</p>
          </section>

          <section data-made-parts aria-busy={data === null} className="design-parts">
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
            const otherName = text.items[other.slug].name;
            return (
              <li key={other.slug} className="w-[62%] max-w-[260px] shrink-0 snap-start lg:w-auto lg:max-w-none">
                <Link to={`/made/${other.slug}`} reloadDocument className="group block rounded-card">
                  <span className="other-image">
                    <StudioImage slug={other.slug} sizes="(min-width: 1024px) 200px, 144px" decorative />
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
