import { ArrowLeft } from 'lucide-react';
import { useEffect } from 'react';
import { Link } from 'react-router';
import { Composer } from '../../components/Composer';
import { SitePicture } from '../../components/SitePicture';
import { BAND, UNDER_BAR } from '../../components/SoonShell';
import { Stage } from '../../components/Stage';
import { useCopy } from '../../hooks/useCopy';
import { usePageData } from '../../hooks/usePageData';
import { MADE, madeOf, type MadeItem, type MadePicture } from '../../made';
import { NotFound } from '../NotFound';
import { LEAD, Phrases, RenderNote, SECTION, SECTION_TITLE, TITLE, WIDE } from './LandingPage';

const BACK = 'inline-flex h-11 items-center gap-2 rounded-key text-body font-semibold text-site-fg-3 hover:text-site-fg';

/**
 * 設計の絵の1枚。出し方は、絵の地で決まる（src/made.ts の look）。
 * - melt：設計の面の上で、ふちを溶かす。地が面より少し明るい絵は、面より暗い所だけを重ねて、地を面の色に揃える。
 * - photo：地に濃淡がある絵。角の丸い写真の形で、影を付けて浮かせる。
 * - dark：明かりを点けた絵。暗い舞台の上で、ふちを溶かし、舞台より明るい所だけを重ねる。
 */
function Picture({ picture, alt, sizes, eager = false }: { picture: MadePicture; alt: string; sizes: string; eager?: boolean }) {
  if (picture.look === 'photo') return <SitePicture name={picture.name} alt={alt} sizes={sizes} eager={eager} className="shadow-float" />;
  return (
    <div className={picture.look === 'dark' ? 'mix-blend-lighten' : 'mix-blend-darken'}>
      <SitePicture name={picture.name} alt={alt} sizes={sizes} eager={eager} melt />
    </div>
  );
}

/** 一覧での置き方。大きさをそろえず、左右にずらして並べる（箱の格子にしない）。 */
const PLACES = ['md:col-span-7', 'md:col-span-5 md:mt-32', 'mt-10 md:col-span-5 md:mt-8', 'mt-10 md:col-span-7 md:mt-28'];
const PLACE_SIZES = ['(min-width: 1280px) 650px, (min-width: 768px) 56vw, 100vw', '(min-width: 1280px) 460px, (min-width: 768px) 40vw, 100vw'];

/** 最後の段：暗い舞台の上の、書きこむ所。 */
function Ask() {
  const text = useCopy().site.made;
  return (
    <Stage className={`${BAND} ${SECTION} flex flex-col items-center text-center`}>
      <h2 className={SECTION_TITLE}>
        <Phrases phrases={text.ask} />
      </h2>
      <Composer className="mt-8 w-full max-w-[640px] md:mt-12" />
    </Stage>
  );
}

/**
 * 作られた物の一覧（DESIGN003）。設計の面の上に、設計の絵を大きく並べる。絵を押すと、1件のページへ。
 * 載せるのは、設計の道具が出した絵と、その物の呼び名だけ（src/made.ts）。大きさ、値段、作った数は書かない。
 */
export function MadePage() {
  const copy = useCopy();
  const text = copy.site.made;
  useEffect(() => {
    document.title = text.pageTitle;
  }, [text.pageTitle]);

  return (
    <div data-made-page data-bands>
      <section className={`${BAND} ${UNDER_BAR} bg-site-studio pb-20 text-site-fg md:pb-28 xl:pb-40`}>
        <div className={WIDE}>
          <h1 className={TITLE}>
            <Phrases phrases={copy.site.landing.made.title} />
          </h1>
          <p className={`${LEAD} mt-4 text-site-fg md:mt-6`}>{text.lead}</p>
          <RenderNote className="mt-3 text-site-fg-3">{copy.site.landing.made.note}</RenderNote>
          <ul className="mt-10 grid md:mt-16 md:grid-cols-12 md:gap-x-6">
            {MADE.map((item, index) => {
              const cover = item.pictures.find((picture) => picture.name === item.cover) ?? item.pictures[0];
              const name = text.items[item.slug].name;
              return (
                <li key={item.slug} data-made-card={item.slug} className={PLACES[index % PLACES.length]}>
                  <Link to={`/made/${item.slug}`} reloadDocument className="group block rounded-picture">
                    <Picture picture={cover} alt={text.alt(name, text.views[cover.view])} sizes={PLACE_SIZES[index % 4 === 0 || index % 4 === 3 ? 0 : 1]} eager={index === 0} />
                    <span className="mt-4 block text-title font-bold text-site-fg group-hover:underline md:text-hero-sm">{name}</span>
                    <span className="mt-1 block text-body text-site-fg-3">{text.pictures(item.pictures.length)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </section>
      <Ask />
    </div>
  );
}

/** 1件のページの、ほかの物への道。 */
function Others({ item }: { item: MadeItem }) {
  const text = useCopy().site.made;
  return (
    <section data-made-others className={`${WIDE} ${SECTION} text-site-fg`}>
      <h2 className={SECTION_TITLE}>{text.others}</h2>
      <ul className="mt-8 border-t border-site-line-2 md:mt-12">
        {MADE.filter((other) => other.slug !== item.slug).map((other) => (
          <li key={other.slug} className="border-b border-site-line-2">
            <Link to={`/made/${other.slug}`} reloadDocument className="group flex min-h-20 items-center justify-between gap-6 rounded-key py-5">
              <span className="text-subhead font-bold group-hover:underline md:text-title">{text.items[other.slug].name}</span>
              <span className="shrink-0 text-body text-site-fg-2">{text.pictures(other.pictures.length)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * 作られた物の1件（DESIGN003）。上に、呼び名と大きな絵。下に、ほかの向きの絵を、向きの名前と一緒に。明かりを点けた絵は、暗い舞台の上に。
 * 書くのは、絵から分かることだけ（何の絵か、どの向きか）。大きさ、値段、できた日、話は書かない。
 */
export function MadeItemPage() {
  const copy = useCopy();
  const text = copy.site.made;
  const page = usePageData();
  const item = page?.kind === 'made-item' ? madeOf(page.slug) : undefined;
  const title = item ? text.itemTitle(text.items[item.slug].name) : null;
  useEffect(() => {
    if (title) document.title = title;
  }, [title]);
  if (!item) return <NotFound />;

  const name = text.items[item.slug].name;
  const alt = (picture: MadePicture) => text.alt(name, text.views[picture.view]);
  const [cover, ...rest] = item.pictures;
  const light = rest.filter((picture) => picture.look !== 'dark');
  const dark = rest.filter((picture) => picture.look === 'dark');

  return (
    <div data-made-item={item.slug} data-bands>
      <section className={`${BAND} ${UNDER_BAR} bg-site-studio pb-20 text-site-fg md:pb-28`}>
        <div className={WIDE}>
          <Link to="/made" reloadDocument className={BACK}>
            <ArrowLeft aria-hidden="true" size={18} />
            {text.back}
          </Link>
          <h1 className={`${TITLE} mt-4`}>{name}</h1>
          <RenderNote className="mt-4 text-site-fg-3">{copy.site.landing.made.note}</RenderNote>
          <figure data-made-cover className="mx-auto mt-6 max-w-[920px] md:mt-10">
            <Picture picture={cover} alt={alt(cover)} sizes="(min-width: 1280px) 920px, 100vw" eager />
            <figcaption className="mt-4 text-center text-body text-site-fg-3">{text.views[cover.view]}</figcaption>
          </figure>
          {light.length > 0 && (
            <ul data-made-views className="mt-16 grid gap-y-14 md:mt-24 md:grid-cols-2 md:gap-x-6">
              {light.map((picture, index) => (
                <li key={picture.name} className={index % 2 === 1 ? 'md:mt-24' : ''}>
                  <figure>
                    <Picture picture={picture} alt={alt(picture)} sizes="(min-width: 1280px) 560px, (min-width: 768px) 48vw, 100vw" />
                    <figcaption className="mt-4 text-body text-site-fg-3">{text.views[picture.view]}</figcaption>
                  </figure>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
      {dark.map((picture) => (
        <Stage key={picture.name} data-made-lit className={`${BAND} py-16 md:py-24`}>
          <figure className="mx-auto max-w-[920px]">
            <Picture picture={picture} alt={alt(picture)} sizes="(min-width: 1280px) 920px, 100vw" />
            <figcaption className="mt-2 text-center text-body text-site-stage-fg-2">{text.views[picture.view]}</figcaption>
          </figure>
        </Stage>
      ))}
      <Others item={item} />
      <Ask />
    </div>
  );
}
