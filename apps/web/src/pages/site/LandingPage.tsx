import { ArrowUp } from 'lucide-react';
import { useEffect } from 'react';
import { Link } from 'react-router';
import { Composer } from '../../components/Composer';
import { Reveal } from '../../components/Reveal';
import { SitePicture, type SitePictureName } from '../../components/SitePicture';
import { BAND, UNDER_BAR } from '../../components/SoonShell';
import { Stage } from '../../components/Stage';
import { useCopy } from '../../hooks/useCopy';
import { usePageData } from '../../hooks/usePageData';
import type { Product } from '../../data/pages';

/**
 * 句の切れ目でだけ折り返す題。
 * 句の終わりの空白（英語）は、句の外に出す。句の中に置くと、行の中でも消えて、次の句とくっつくため。
 */
export function Phrases({ phrases }: { phrases: readonly string[] }) {
  return (
    <>
      {phrases.map((phrase) => [
        <span key={phrase} className="inline-block">
          {phrase.trimEnd()}
        </span>,
        phrase.endsWith(' ') ? ' ' : null,
      ])}
    </>
  );
}

/** 題（h1）。幅で3つの段：767px 以下、768〜1279px、1280px 以上。色は置く面が決める。 */
export const TITLE = 'text-display-sm font-bold md:text-hero xl:text-display';
/** 暗い舞台の上の、入口の題。4つの段（767px 以下、768〜1023px、1024〜1279px、1280px 以上）。 */
export const STAGE_TITLE = 'text-display-sm font-bold md:text-hero lg:text-display xl:text-mega';
/** 段の題（h2）。 */
export const SECTION_TITLE = 'text-hero-sm font-bold md:text-display-sm xl:text-hero';
/** 説明の1文。1行は 35 字ほどまで。 */
export const LEAD = 'max-w-[35em] text-read md:text-lead';
/** 段の上下の余白。767px 以下で 80px、768px 以上で 112px、1280px 以上で 160px。 */
export const SECTION = 'py-20 md:py-28 xl:py-40';
/** 絵の並ぶ幅。幅 1920px でも、絵は元の大きさより伸びない。 */
export const WIDE = 'mx-auto w-full max-w-[1120px]';
/** 2列のうちの1列の絵の sizes。 */
const HALF = '(min-width: 1280px) 560px, (min-width: 768px) 48vw, 100vw';

/** 絵の近くの小さな1行：設計の絵で、実物の写真ではない。色は置く面が決める。 */
export function RenderNote({ children, className = '' }: { children: string; className?: string }) {
  return (
    <p data-render-note className={`text-small ${className}`}>
      {children}
    </p>
  );
}

/** 書いている所の形（「言う。」の段の絵）。文の例は作り話になるので、形だけ。飾りで、読み上げには出さない。 */
function Saying() {
  return (
    <div data-say aria-hidden="true" className="glass-light mx-auto flex w-full max-w-[460px] -rotate-2 flex-col gap-4 rounded-picture p-8 md:p-10">
      <span className="h-3 w-4/5 rounded-chip bg-site-fg" />
      <span className="h-3 w-3/5 rounded-chip bg-site-fg-2" />
      <span className="flex items-center gap-2">
        <span className="h-3 w-2/5 rounded-chip bg-site-fg-2" />
        <span className="h-6 w-0.5 bg-site-fg" />
      </span>
      <span className="mt-4 grid size-12 place-items-center self-end rounded-full bg-site-primary text-site-bg">
        <ArrowUp size={22} strokeWidth={2.5} />
      </span>
    </div>
  );
}

/**
 * 今までに設計した物の絵。同じ大きさの箱を並べず、大きさと高さをずらして置く。
 * 地の色が面（site-studio）と近い絵は、ふちを面に溶かす。地に濃淡のある絵（lamp、assembly）は溶けないので、角の丸い写真として置く。
 * 溶かす絵は、面より暗い所だけを重ねる（mix-blend-mode: darken）。絵の地が面より少し明るくても、面の色に揃う（絵のファイルは変えない）。
 * 入口（LP）とハブが使う。
 */
export function Made({ className = '', more = false }: { className?: string; more?: boolean }) {
  const copy = useCopy();
  const text = copy.site.landing.made;
  const pictures: { name: SitePictureName; alt: string; place: string; sizes: string; photo?: boolean }[] = [
    { name: 'macropad4', alt: text.alt.macropad4, place: 'md:col-span-8', sizes: '(min-width: 1280px) 740px, (min-width: 768px) 64vw, 100vw' },
    { name: 'knob', alt: text.alt.knob, place: 'md:col-span-4 md:mt-28', sizes: '(min-width: 1280px) 370px, (min-width: 768px) 32vw, 100vw' },
    { name: 'lamp', alt: text.alt.lamp, photo: true, place: 'mt-6 md:col-span-5 md:mt-4', sizes: '(min-width: 1280px) 460px, (min-width: 768px) 40vw, 100vw' },
    { name: 'assembly', alt: text.alt.assembly, photo: true, place: 'mt-6 md:col-span-7 md:mt-24', sizes: '(min-width: 1280px) 650px, (min-width: 768px) 56vw, 100vw' },
  ];
  return (
    <section data-made className={`${BAND} bg-site-studio text-site-fg ${SECTION} ${className}`}>
      <div className={WIDE}>
        <Reveal>
          <h2 className={SECTION_TITLE}>
            <Phrases phrases={text.title} />
          </h2>
          <RenderNote className="mt-4 text-site-fg-3">{text.note}</RenderNote>
        </Reveal>
        <ul className="mt-6 grid md:mt-10 md:grid-cols-12 md:gap-x-6">
          {pictures.map((picture) => (
            <li key={picture.name} className={picture.place}>
              {/* 重ね方は、現れる動きの箱に付ける（動いている間、箱の中は外と混ざらないため） */}
              <Reveal className={picture.photo ? '' : 'mix-blend-darken'}>
                <SitePicture name={picture.name} alt={picture.alt} sizes={picture.sizes} melt={!picture.photo} className={picture.photo ? 'shadow-float' : ''} />
              </Reveal>
            </li>
          ))}
        </ul>
        {/* ハブでは、1件ずつのページ（/made。DESIGN003）へ行ける */}
        {more && (
          <p className="mt-10 md:mt-14">
            <Link to="/made" reloadDocument data-made-all className="inline-flex h-11 items-center rounded-key text-body font-semibold text-site-fg hover:underline">
              {copy.site.hub.madeAll}
            </Link>
          </p>
        )}
      </div>
    </section>
  );
}

/** 棚にある物（運営が並べた商品。あるときだけ）。箱で囲まず、線で区切った大きな行。 */
export function Shelf({ products }: { products: Product[] }) {
  const copy = useCopy();
  const text = copy.site.landing.shelf;
  if (products.length === 0) return null;
  return (
    <section data-shelf className={`${WIDE} ${SECTION}`}>
      <h2 className={`${SECTION_TITLE} text-site-fg`}>{text.title}</h2>
      <ul className="mt-8 border-t border-site-line-2 md:mt-12">
        {products.map((product) => (
          <li key={product.id} className="border-b border-site-line-2">
            <Link to={`/products/${product.id}`} reloadDocument className="group press flex flex-col gap-1 py-6 md:flex-row md:items-baseline md:justify-between md:gap-10 md:py-9">
              <span className="min-w-0">
                <span className="block text-title font-bold wrap-anywhere text-site-fg group-hover:underline md:text-hero-sm">{product.name}</span>
                {product.tagline && <span className="mt-1 block text-body wrap-anywhere text-site-fg-2 md:text-subhead">{product.tagline}</span>}
              </span>
              {product.price_yen !== null && <span className="shrink-0 text-body text-site-fg-2 md:text-subhead">{copy.site.products.price(product.price_yen)}</span>}
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-4">
        <Link to="/products" reloadDocument className="inline-flex h-11 items-center rounded-key text-body text-site-fg-2 hover:text-site-fg hover:underline">
          {text.all}
        </Link>
      </p>
    </section>
  );
}

/**
 * 新しいサイトの入口（LP。SOON001、見た目は DESIGN002）。ログインしていない人が最初に見る所。
 * 段は、地で分ける：暗い舞台（光とガラス）、絵の面（設計の絵を、ふちを溶かして置く）、白（読む所）。
 * 主な動作は1つ：書きこむ所（上と下に同じ物）。書いた物を持って「作る」へ移る。
 */
export function LandingPage() {
  const copy = useCopy();
  const text = copy.site.landing;
  const page = usePageData();
  const products = page?.kind === 'landing' ? page.products : [];
  useEffect(() => {
    document.title = text.pageTitle;
  }, [text.pageTitle]);

  const visuals = [
    <Saying key="say" />,
    <SitePicture key="board" name="board" alt={text.made.alt.board} sizes={HALF} melt />,
    <SitePicture key="exploded" name="macropad4-exploded" alt={text.made.alt.exploded} sizes={HALF} melt />,
  ];

  return (
    <div data-landing data-bands>
      {/* 1：題、1文、書きこむ所。下に、設計の絵が暗い舞台から浮かぶ */}
      <Stage data-hero className={`${BAND} ${UNDER_BAR} flex flex-col items-center pb-10 text-center md:pb-14`}>
        <h1 className={STAGE_TITLE}>
          <Phrases phrases={text.title} />
        </h1>
        <p className={`${LEAD} mt-5 text-site-stage-fg-2 md:mt-7`}>{text.lead}</p>
        <Composer className="mt-8 w-full max-w-[640px] md:mt-12" />
        <div data-float className="mt-4 w-full max-w-[920px] mix-blend-lighten md:mt-0">
          <SitePicture name="light3-lit" alt={text.made.alt.light3} sizes="(min-width: 1024px) 920px, 100vw" eager melt />
        </div>
        <RenderNote className="text-site-stage-fg-2">{text.made.note}</RenderNote>
      </Stage>

      {/* 2：3つの段。段ごとに、見て分かる物を1つ。左右を入れ替えて置く */}
      <section data-steps className={`${BAND} bg-site-studio text-site-fg ${SECTION}`}>
        <ol className={`${WIDE} flex flex-col gap-16 md:gap-24 xl:gap-32`}>
          {text.steps.map((step, index) => (
            <li key={step.title} className="grid items-center gap-6 md:grid-cols-2 md:gap-16">
              <Reveal className={index % 2 === 1 ? 'md:order-2' : ''}>
                <p aria-hidden="true" className="text-lead font-bold text-site-fg-3">
                  {index + 1}
                </p>
                <h2 className={`${SECTION_TITLE} mt-2`}>{step.title}</h2>
                <p className={`${LEAD} mt-4 max-w-[26em] text-site-fg-3 md:mt-6`}>{step.body}</p>
                {index > 0 && <RenderNote className="mt-4 text-site-fg-3">{text.made.note}</RenderNote>}
              </Reveal>
              <Reveal className={index === 2 ? 'mix-blend-darken' : ''}>{visuals[index]}</Reveal>
            </li>
          ))}
        </ol>
      </section>

      {/* 3：自由の1文。暗い舞台に、文だけ */}
      <Stage data-freedom className={`${BAND} py-28 text-center md:py-40 xl:py-56`}>
        <Reveal>
          <h2 className="text-display-sm font-bold md:text-hero lg:text-display">
            <Phrases phrases={text.freedom} />
          </h2>
        </Reveal>
      </Stage>

      {/* 4：線。止めるのは、3つのときだけ */}
      <section data-limits className={`${WIDE} ${SECTION} grid gap-10 text-site-fg lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-20`}>
        <Reveal>
          <h2 className={SECTION_TITLE}>
            <Phrases phrases={text.limits.title} />
          </h2>
          <p className={`${LEAD} mt-5 text-site-fg-2 md:mt-7`}>{text.limits.rest}</p>
        </Reveal>
        <ol className="border-t border-site-line-2">
          {text.limits.items.map((item, index) => (
            <li key={item} className="border-b border-site-line-2">
              <Reveal className="flex items-baseline gap-6 py-6 md:gap-10 md:py-8">
                <span aria-hidden="true" className="w-6 shrink-0 text-lead font-bold text-site-fg-2">
                  {index + 1}
                </span>
                <span className="text-title font-bold md:text-hero-sm">{item}</span>
              </Reveal>
            </li>
          ))}
        </ol>
      </section>

      {/* 5：今までの物。設計の絵 */}
      <Made />

      <Shelf products={products} />

      {/* 6：いまの状態と、もう一度、書きこむ所 */}
      <Stage data-status className={`${BAND} ${SECTION} flex flex-col items-center text-center`}>
        <Reveal className="flex w-full flex-col items-center">
          <h2 className={SECTION_TITLE}>{text.status.title}</h2>
          <p className={`${LEAD} mt-4 text-site-stage-fg-2 md:mt-6`}>{text.status.body}</p>
          <Composer className="mt-10 w-full max-w-[640px] md:mt-14" />
        </Reveal>
      </Stage>
    </div>
  );
}
