import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Composer } from '../../components/Composer';
import { BAND, UNDER_BAR } from '../../components/SoonShell';
import { Stage } from '../../components/Stage';
import { useCopy, useLocale } from '../../hooks/useCopy';
import { useMe } from '../../hooks/useMe';
import { usePageData } from '../../hooks/usePageData';
import { WANT_STATUSES, cancelOwnWant, fetchOwnWants, type OwnWant } from '../../lib/want';
import { LEAD, Made, Phrases, SECTION, SECTION_TITLE, Shelf, TITLE, WIDE } from './LandingPage';

const TEXT_BUTTON = 'inline-flex h-11 items-center rounded-key text-body text-site-fg-2 hover:text-site-fg hover:underline';

/** 送った日（UTC の日。YYYY-MM-DD）を、その言語の日付にする。 */
function dayText(day: string, locale: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return day;
  return new Intl.DateTimeFormat(locale === 'ja' ? 'ja-JP' : 'en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(date);
}

/** 頼んだ物の1つ。箱で囲まず、線で区切った行。進み具合は、起きた所までを塗る。 */
function WantItem({ item, onCancelled }: { item: OwnWant; onCancelled: () => void }) {
  const copy = useCopy();
  const locale = useLocale();
  const text = copy.site.hub.wants;
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const at = Math.max(0, WANT_STATUSES.indexOf(item.status));
  const label = text.status[WANT_STATUSES[at]];

  const cancel = async () => {
    setBusy(true);
    const done = await cancelOwnWant(item.id).catch(() => false);
    setBusy(false);
    if (done) onCancelled();
    else setAsking(false);
  };

  return (
    <li data-want-item className="grid gap-4 border-b border-site-line-2 py-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-start md:gap-10 md:py-8">
      <div className="min-w-0">
        <p className="line-clamp-3 text-subhead font-bold whitespace-pre-wrap wrap-anywhere text-site-fg md:text-title">{item.want}</p>
        <p className="mt-2 text-small text-site-fg-2">{text.sent(dayText(item.created_day, locale))}</p>
      </div>
      <div className="flex flex-col gap-2 md:items-end">
        <div data-want-status={item.status} className="flex items-center gap-3">
          <span role="img" aria-label={`${text.statusLabel}：${label}（${at + 1} / ${WANT_STATUSES.length}）`} className="flex items-center gap-1">
            {WANT_STATUSES.map((status, index) => (
              <span key={status} className={`h-1.5 w-6 rounded-chip ${index <= at ? 'bg-site-fg' : 'bg-site-key'}`} />
            ))}
          </span>
          <span aria-hidden="true" className="text-body font-semibold text-site-fg">
            {label}
          </span>
        </div>
        {asking ? (
          <p className="flex flex-wrap items-center gap-x-4 text-body text-site-fg-2 md:justify-end">
            <span role="status">{text.cancelAsk}</span>
            <button type="button" disabled={busy} onClick={() => void cancel()} className={`${TEXT_BUTTON} font-semibold text-site-fg underline disabled:opacity-60`}>
              {text.cancelYes}
            </button>
            <button type="button" disabled={busy} onClick={() => setAsking(false)} className={TEXT_BUTTON}>
              {text.cancelNo}
            </button>
          </p>
        ) : (
          <button type="button" aria-label={text.cancelLabel(item.want.slice(0, 24))} onClick={() => setAsking(true)} className={TEXT_BUTTON}>
            {text.cancel}
          </button>
        )}
      </div>
    </li>
  );
}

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
              {wants.map((item) => (
                <WantItem key={item.id} item={item} onCancelled={() => setWants((list) => (Array.isArray(list) ? list.filter((other) => other.id !== item.id) : list))} />
              ))}
            </ul>
          )}
        </div>
        <p className="mt-6 text-small text-site-fg-2">{copy.site.landing.status.body}</p>
      </section>

      <Made />

      <Shelf products={products} />

      <p className={`${WIDE} py-10 text-center`}>
        <Link to="/welcome" reloadDocument className={TEXT_BUTTON}>
          {text.welcome}
        </Link>
      </p>
    </div>
  );
}
