import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Composer } from '../../components/Composer';
import { BAND, UNDER_BAR } from '../../components/SoonShell';
import { Stage } from '../../components/Stage';
import { TEXT_BUTTON, WantItem } from '../../components/WantItem';
import { useCopy } from '../../hooks/useCopy';
import { useMe } from '../../hooks/useMe';
import { usePageData } from '../../hooks/usePageData';
import { fetchOwnWants, type OwnWant } from '../../lib/want';
import { LEAD, Made, Phrases, SECTION, SECTION_TITLE, Shelf, TITLE, WIDE } from './LandingPage';

/** ホームに出す、頼んだ物の数（新しい順）。もっとあれば、「頼んだ物」の一覧へ。 */
const HUB_WANTS = 3;

/**
 * ログインした人の場所（ハブ。DESIGN002）。上から、あいさつと書きこむ所、自分が頼んだ物と進み具合、棚、今までの物。
 * HTML は人によって変えない。名前は /api/me、頼んだ物は /api/account/wants を、載った後に読む。
 * ほかの人の頼んだ物、数、まだ起きていない工程は出さない。
 */
export function HubPage() {
  const copy = useCopy();
  const text = copy.site.hub;
  const page = usePageData();
  const products = page?.kind === 'hub' ? page.products : [];
  const { user } = useMe();
  const [wants, setWants] = useState<OwnWant[] | null | 'failed'>(null);
  useEffect(() => {
    document.title = text.pageTitle;
  }, [text.pageTitle]);
  useEffect(() => {
    let current = true;
    fetchOwnWants()
      .then((list) => current && setWants(list ?? 'failed'))
      .catch(() => current && setWants('failed'));
    return () => {
      current = false;
    };
  }, []);

  return (
    <div data-hub data-bands>
      <Stage data-hub-top className={`${BAND} ${UNDER_BAR} flex flex-col items-center pb-20 text-center md:pb-28`}>
        {/* 名前は、載った後に入る。先に1行分の場所を取り、入っても下が動かないようにする */}
        <p data-hello className="min-h-8 text-read text-site-stage-fg-2 md:text-lead">
          {text.hello(user ? (user.display_name ?? user.handle) : null)}
        </p>
        <h1 className={`${TITLE} mt-3`}>
          <Phrases phrases={text.title} />
        </h1>
        <Composer className="mt-8 w-full max-w-[640px] md:mt-12" />
        <p className="mt-5 max-w-[35em] text-small text-site-stage-fg-2">{copy.site.make.kept}</p>
      </Stage>

      {/* 自分が頼んだ物。読みこむ前から3行分の場所を取り、届いても下が大きく動かないようにする */}
      <section data-wants aria-busy={wants === null} className={`${WIDE} ${SECTION} text-site-fg`}>
        <h2 className={SECTION_TITLE}>{text.wants.title}</h2>
        <div className="mt-8 min-h-[330px] md:mt-12">
          {wants === 'failed' ? (
            <p role="alert" className={`${LEAD} text-site-fg-2`}>
              {text.wants.failed}
            </p>
          ) : wants === null ? null : wants.length === 0 ? (
            <p data-wants-empty className={`${LEAD} text-site-fg-2`}>
              {text.wants.empty}
            </p>
          ) : (
            <ul className="border-t border-site-line-2">
              {wants.slice(0, HUB_WANTS).map((item) => (
                <WantItem key={item.id} item={item} onCancelled={() => setWants((list) => (Array.isArray(list) ? list.filter((other) => other.id !== item.id) : list))} />
              ))}
            </ul>
          )}
        </div>
        {Array.isArray(wants) && wants.length > HUB_WANTS && (
          <p className="mt-4">
            <Link to="/requests" reloadDocument data-wants-all className={`${TEXT_BUTTON} font-semibold text-site-fg`}>
              {text.all}
            </Link>
          </p>
        )}
        <p className="mt-6 text-small text-site-fg-2">{copy.site.landing.status.body}</p>
      </section>

      <Made more />

      <Shelf products={products} />

      <p className={`${WIDE} py-10 text-center`}>
        <Link to="/welcome" reloadDocument className={TEXT_BUTTON}>
          {text.welcome}
        </Link>
      </p>
    </div>
  );
}
