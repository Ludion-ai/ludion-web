import { ArrowUp } from 'lucide-react';
import { useEffect } from 'react';
import { Link } from 'react-router';
import { Reveal } from '../../components/Reveal';
import { SitePicture, type SitePictureName } from '../../components/SitePicture';
import { BAND } from '../../components/SoonShell';
import { PRIMARY_BUTTON } from '../../components/WantForm';
import { useCopy } from '../../hooks/useCopy';
import { usePageData } from '../../hooks/usePageData';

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

/** 題（h1）。幅で3つの段：767px 以下、768〜1279px、1280px 以上。 */
export const TITLE = 'text-display-sm font-bold text-site-fg md:text-hero xl:text-display';
/** 段の題（h2）。同じ3つの段。 */
export const SECTION_TITLE = 'text-hero-sm font-bold text-site-fg md:text-display-sm xl:text-hero';
/** 説明の1文。1行は 35 字ほどまで。 */
export const LEAD = 'max-w-[35em] text-read text-site-fg-2 md:text-lead';
/** 段の上下の余白。767px 以下で 80px、768px 以上で 112px、1280px 以上で 160px。 */
const SECTION = 'py-20 md:py-28 xl:py-40';
/** 絵の並ぶ幅。幅 1920px でも、絵は元の大きさより伸びない。 */
const WIDE = 'mx-auto w-full max-w-[1120px]';
/** 段の絵の sizes（2列のうちの1列）。 */
const HALF = '(min-width: 1280px) 520px, (min-width: 768px) 46vw, 92vw';

/** 絵の近くの小さな1行：設計の絵で、実物の写真ではない。 */
function RenderNote({ children, className = '' }: { children: string; className?: string }) {
  return (
    <p data-render-note className={`text-small text-site-fg-2 ${className}`}>
      {children}
    </p>
  );
}

/** 書きこむ所の見た目（1段目の案 A）。文は「作る」の最初の問い。 */
function Ask({ children, className = '' }: { children: string; className?: string }) {
  return (
    <span className={`flex items-center gap-2 text-site-fg-2 ${className}`}>
      <span aria-hidden="true" className="h-[1.2em] w-0.5 shrink-0 bg-site-fg" />
      {children}
    </span>
  );
}

/**
 * 新しいサイトの入口（LP。SOON001、見た目は DESIGN001）。1つの段に、言うことは1つ、押す所は1つ。
 * 段は地の色で分ける（白、うすい灰色、濃い帯）。主な動作は「作りはじめる」の1つ（上と下に同じものを置く）。
 * 1段目は案が2つ：A は言葉が主役（書きこむ所のように見える入口）、B は物が主役（設計の絵）。
 */
export function LandingPage() {
  const copy = useCopy();
  const text = copy.site.landing;
  const page = usePageData();
  const products = page?.kind === 'landing' ? page.products : [];
  const hero = page?.kind === 'landing' && page.hero === 'b' ? 'b' : 'a';
  const ask = copy.site.make.steps.want.title.join('');
  useEffect(() => {
    document.title = text.pageTitle;
  }, [text.pageTitle]);

  const stepPictures: { name: SitePictureName; alt: string }[] = [
    { name: 'board', alt: text.made.alt.board },
    { name: 'assembly', alt: text.made.alt.assembly },
  ];
  const made: { name: SitePictureName; alt: string }[] = [
    { name: 'macropad4', alt: text.made.alt.macropad4 },
    { name: 'knob', alt: text.made.alt.knob },
    { name: 'lamp', alt: text.made.alt.lamp },
    { name: 'light3-lit', alt: text.made.alt.light3 },
  ];

  return (
    <div data-landing data-bands>
      {/* 1：題、1文、主な動作。案 A は言葉が主役、案 B は物が主役 */}
      {hero === 'a' ? (
        <section data-hero="a" className="flex flex-col items-center pt-16 pb-20 text-center md:pt-20 md:pb-28 xl:pt-24 xl:pb-40">
          <h1 className={TITLE}>
            <Phrases phrases={text.title} />
          </h1>
          <p className={`${LEAD} mt-6 md:mt-8`}>{text.lead}</p>
          <Link to="/make" reloadDocument data-entry className="press mt-10 block w-full max-w-[720px] rounded-picture border border-site-line bg-site-bg p-6 text-left shadow-float md:mt-14 md:p-8">
            <Ask className="text-lead md:text-title">{ask}</Ask>
            <span className="mt-12 flex justify-end md:mt-16">
              <span className="inline-flex h-12 items-center justify-center rounded-chip bg-site-primary px-8 text-input font-semibold text-site-bg">{text.start}</span>
            </span>
          </Link>
        </section>
      ) : (
        // 幅 1280px 以上では、左に題、右に絵。絵が最初の画面に入りきるようにする
        <section data-hero="b" className="mx-auto grid w-full max-w-[1200px] items-center gap-10 pt-12 pb-20 text-center md:gap-12 md:pt-16 md:pb-28 xl:grid-cols-[minmax(0,1fr)_600px] xl:gap-16 xl:pt-24 xl:pb-40 xl:text-left">
          <div className="flex flex-col items-center xl:items-start">
            <h1 className={TITLE}>
              <Phrases phrases={text.title} />
            </h1>
            <p className={`${LEAD} mt-6 md:mt-8`}>{text.lead}</p>
            <Link to="/make" reloadDocument className={`${PRIMARY_BUTTON} mt-8 md:mt-10`}>
              {text.start}
            </Link>
          </div>
          <figure className="mx-auto w-full max-w-[720px]">
            <SitePicture name="macropad4-exploded" alt={text.made.alt.exploded} sizes="(min-width: 1280px) 600px, (min-width: 768px) 720px, 92vw" eager />
            <figcaption>
              <RenderNote className="mt-3">{text.made.note}</RenderNote>
            </figcaption>
          </figure>
        </section>
      )}

      {/* 2：3つの段。段ごとに、見て分かる物を1つ */}
      <section data-steps className={`${BAND} bg-site-field ${SECTION}`}>
        <ol className={`${WIDE} flex flex-col gap-20 md:gap-28 xl:gap-40`}>
          {text.steps.map((step, index) => (
            <li key={step.title} className="grid items-center gap-8 md:grid-cols-2 md:gap-12 xl:gap-24">
              <Reveal className={index % 2 === 1 ? 'md:order-2' : ''}>
                <p className="text-body font-semibold text-site-fg-2">{index + 1}</p>
                <h2 className={`${SECTION_TITLE} mt-2 md:mt-4`}>{step.title}</h2>
                <p className="mt-4 max-w-[26em] text-read text-site-fg-2 md:mt-6">{step.body}</p>
              </Reveal>
              <Reveal>
                {index === 0 ? (
                  // 書いている所の形：字の代わりの3本の棒と、その先のカーソル。文は入れない（作り話の例を書かないため）
                  <div aria-hidden="true" data-say className="flex aspect-[1200/832] flex-col justify-between rounded-picture bg-site-bg p-6 md:p-8 xl:p-10">
                    <span className="flex flex-col gap-3 md:gap-4">
                      <span className="h-4 w-4/5 rounded-chip bg-site-key md:h-5" />
                      <span className="h-4 w-3/5 rounded-chip bg-site-key md:h-5" />
                      <span className="flex items-center gap-2">
                        <span className="h-4 w-2/5 rounded-chip bg-site-key md:h-5" />
                        <span className="h-6 w-0.5 bg-site-fg md:h-7" />
                      </span>
                    </span>
                    <span className="flex size-12 items-center justify-center self-end rounded-chip bg-site-primary text-site-bg">
                      <ArrowUp className="size-5" />
                    </span>
                  </div>
                ) : (
                  <figure>
                    <SitePicture name={stepPictures[index - 1].name} alt={stepPictures[index - 1].alt} sizes={HALF} />
                    <figcaption>
                      <RenderNote className="mt-3">{text.made.note}</RenderNote>
                    </figcaption>
                  </figure>
                )}
              </Reveal>
            </li>
          ))}
        </ol>
      </section>

      {/* 3：濃い帯に、1文だけ */}
      <section data-freedom className={`${BAND} bg-site-primary py-28 text-center md:py-40 xl:py-56`}>
        <Reveal>
          <h2 className="text-hero-sm font-bold text-site-bg md:text-hero xl:text-display">
            <Phrases phrases={text.freedom} />
          </h2>
        </Reveal>
      </section>

      {/* 4：線。止めるのは、3つのときだけ */}
      <section data-limits className={`${SECTION} text-center`}>
        <Reveal className={WIDE}>
          <h2 className={SECTION_TITLE}>
            <Phrases phrases={text.limits.title} />
          </h2>
          <ol className="mt-12 grid gap-8 md:mt-16 md:grid-cols-3 md:gap-6 xl:mt-20">
            {text.limits.items.map((item, index) => (
              <li key={item}>
                <p className="text-body font-semibold text-site-fg-2">{index + 1}</p>
                <p className="mt-2 text-title font-bold text-site-fg xl:text-hero-sm">{item}</p>
              </li>
            ))}
          </ol>
          <p className={`${LEAD} mx-auto mt-12 md:mt-16 xl:mt-20`}>{text.limits.rest}</p>
        </Reveal>
      </section>

      {/* 5：今までに作られた物。設計の絵だけ */}
      <section data-made className={`${BAND} bg-site-field ${SECTION}`}>
        <div className={WIDE}>
          <Reveal className="text-center">
            <h2 className={SECTION_TITLE}>
              <Phrases phrases={text.made.title} />
            </h2>
            <RenderNote className="mt-4">{text.made.note}</RenderNote>
          </Reveal>
          <ul className="mt-12 grid gap-4 md:mt-16 md:grid-cols-2 md:gap-6 xl:mt-20">
            {made.map((picture) => (
              <li key={picture.name}>
                <Reveal>
                  <SitePicture name={picture.name} alt={picture.alt} sizes={HALF} />
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {products.length > 0 && (
        <section data-shelf className={`${WIDE} pt-20 md:pt-28 xl:pt-40`}>
          <h2 className={`${SECTION_TITLE} text-center`}>{text.shelf.title}</h2>
          <ul className="mt-10 flex flex-col gap-3 md:mt-16 md:gap-4">
            {products.map((product) => (
              <li key={product.id}>
                <Link to={`/products/${product.id}`} reloadDocument className="group press flex flex-col gap-1 rounded-picture bg-site-field px-6 py-6 md:flex-row md:items-baseline md:justify-between md:gap-10 md:px-10 md:py-8">
                  <span className="min-w-0">
                    <span className="block text-title font-bold wrap-anywhere text-site-fg group-hover:underline md:text-hero-sm">{product.name}</span>
                    {product.tagline && <span className="mt-1 block text-body wrap-anywhere text-site-fg-2 md:text-subhead">{product.tagline}</span>}
                  </span>
                  {product.price_yen !== null && <span className="shrink-0 text-body text-site-fg-2 md:text-subhead">{copy.site.products.price(product.price_yen)}</span>}
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-center">
            <Link to="/products" reloadDocument className="inline-flex h-11 items-center rounded-key text-body text-site-fg-2 hover:text-site-fg hover:underline">
              {text.shelf.all}
            </Link>
          </p>
        </section>
      )}

      {/* 6：いまの状態と、もう一度「作りはじめる」 */}
      <section data-status className={`${SECTION} flex flex-col items-center text-center`}>
        <Reveal className="flex flex-col items-center">
          <h2 className={SECTION_TITLE}>{text.status.title}</h2>
          <p className={`${LEAD} mt-4 md:mt-6`}>{text.status.body}</p>
          <Link to="/make" reloadDocument className={`${PRIMARY_BUTTON} mt-10 md:mt-14`}>
            {text.start}
          </Link>
        </Reveal>
      </section>
    </div>
  );
}
