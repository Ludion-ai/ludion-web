import { ArrowLeft } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { BAND, UNDER_BAR } from '../../components/SoonShell';
import { Stage } from '../../components/Stage';
import { TEXT_BUTTON, WantItem, dayText } from '../../components/WantItem';
import { useCopy, useLocale } from '../../hooks/useCopy';
import { useLens } from '../../hooks/useLens';
import { localizedPath } from '../../i18n';
import { WANT_STATUSES, cancelOwnWant, fetchOwnWant, fetchOwnWants, type OwnWant, type OwnWantDetail } from '../../lib/want';
import { LEAD, SECTION_TITLE, WIDE } from './LandingPage';

const STAGE_LINK = 'inline-flex h-11 items-center gap-2 rounded-key text-body font-semibold text-site-stage-fg-2 hover:text-site-stage-fg';
const SOLID_BUTTON = 'press inline-flex h-12 items-center rounded-chip bg-site-fg px-6 text-body font-semibold text-site-bg';
const HEADING = 'text-title font-bold text-site-fg md:text-hero-sm';

/**
 * 頼んだ物の一覧（DESIGN003）。本人だけの画面（Worker が、ログインしていない人をログインへ送る）。
 * HTML には、だれの物も入れない。載った後に /api/account/wants で読む。
 */
export function RequestsPage() {
  const copy = useCopy();
  const text = copy.site.requests;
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
    <div data-requests data-bands>
      <Stage className={`${BAND} ${UNDER_BAR} pb-14 md:pb-20`}>
        <div className={WIDE}>
          <h1 className={SECTION_TITLE}>{text.title}</h1>
          <p className={`${LEAD} mt-4 text-site-stage-fg-2`}>{text.lead}</p>
        </div>
      </Stage>
      {/* 読みこむ前から場所を取り、届いても下が大きく動かないようにする */}
      <section data-wants aria-busy={wants === null} className={`${WIDE} min-h-[60dvh] py-10 text-site-fg md:py-16`}>
        {wants === 'failed' ? (
          <p role="alert" className={`${LEAD} text-site-fg-2`}>
            {copy.site.hub.wants.failed}
          </p>
        ) : wants === null ? null : wants.length === 0 ? (
          <div data-wants-empty>
            <p className={`${LEAD} text-site-fg-2`}>{text.empty}</p>
            <Link to="/make" reloadDocument className={`${SOLID_BUTTON} mt-8`}>
              {text.make}
            </Link>
          </div>
        ) : (
          <ul className="border-t border-site-line-2">
            {wants.map((item) => (
              <WantItem key={item.id} item={item} onCancelled={() => setWants((list) => (Array.isArray(list) ? list.filter((other) => other.id !== item.id) : list))} />
            ))}
          </ul>
        )}
        <p className="mt-8 text-small text-site-fg-2">{copy.site.landing.status.body}</p>
      </section>
    </div>
  );
}

/**
 * 進み具合の流れ（暗い舞台の上の、ガラスの板の中）。起きた所までを塗る。今の段にだけ、その段になった日を出す（まだ起きていない段に、日や見こみは出さない）。
 * 届く前（item が null）は、どの段も塗らずに、同じ大きさで出す（届いても、画面が動かないように）。
 * 板の中の字は、どれも強い字（site-stage-fg）。ガラスのうしろで光が動くので、弱い字は 4.5 に余裕がない（画素で測った）。済んだ段と先の段は、太さと丸で分ける。
 */
function Steps({ item }: { item: OwnWantDetail | null }) {
  const copy = useCopy();
  const locale = useLocale();
  const text = copy.site.requests.steps;
  const at = item ? Math.max(0, WANT_STATUSES.indexOf(item.status)) : -1;
  // 今の段になった日。最初の段（受け取った）は、送った日。その先の段は、運営が変えた日が残っているときだけ出す（分からない日を、送った日で埋めない）
  const reachedDay = item ? (item.status_day ?? (item.status === 'received' ? item.created_day : null)) : null;
  const now = reachedDay ? `${text.now}（${text.day(dayText(reachedDay, locale))}）` : text.now;
  return (
    <ol data-request-steps aria-busy={item === null} className="mt-6">
      {WANT_STATUSES.map((status, index) => {
        const reached = index <= at;
        const current = index === at;
        return (
          <li key={status} data-step={status} data-reached={reached ? '' : undefined} aria-current={current ? 'step' : undefined} className="relative flex gap-4 pb-7 last:pb-0">
            {/* 段をつなぐ線。済んだ所までを明るく */}
            {index < WANT_STATUSES.length - 1 && <span aria-hidden="true" className={`absolute top-6 bottom-0 left-[11px] w-0.5 ${index < at ? 'bg-site-stage-fg' : 'bg-site-stage-fg/20'}`} />}
            <span aria-hidden="true" className={`relative mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border-2 ${reached ? 'border-site-stage-fg bg-site-stage-fg' : 'border-site-stage-fg/40'}`}>
              {current && <span className="size-2 rounded-full bg-site-stage" />}
            </span>
            <div className="min-w-0">
              <p className={`text-subhead text-site-stage-fg ${reached ? 'font-bold' : ''}`}>{copy.site.hub.wants.status[status]}</p>
              <p className="mt-0.5 min-h-4 text-small text-site-stage-fg">{item === null ? '' : current ? now : reached ? text.done : text.notYet}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** 伝えた中身の1行。 */
function Row({ label, children }: { label: string; children: string }) {
  return (
    <div className="border-t border-site-line-2 py-4 md:grid md:grid-cols-[200px_minmax(0,1fr)] md:gap-6">
      <dt className="text-body text-site-fg-2">{label}</dt>
      <dd className="mt-1 text-read whitespace-pre-wrap wrap-anywhere text-site-fg md:mt-0">{children}</dd>
    </div>
  );
}

/**
 * 頼んだ物の1件（DESIGN003）。本人だけの画面。上の暗い舞台に、書いた物と、進み具合の流れ（ガラスの板）。下に、運営からの返事と、伝えた中身。
 * HTML と題には、中身を入れない。載った後に /api/account/wants/:id で読む。自分の物でなければ「見つかりません」。
 * 読みこむ前から、上の段の高さと下の段の場所を取る（届いても、画面が動かないように）。
 */
export function RequestPage() {
  const copy = useCopy();
  const locale = useLocale();
  const text = copy.site.requests;
  const { id = '' } = useParams();
  const [item, setItem] = useState<OwnWantDetail | 'missing' | 'failed' | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const panel = useRef<HTMLElement>(null);
  useLens(panel, { bezel: 20, scale: 44, blur: 8 });
  useEffect(() => {
    document.title = text.itemTitle;
  }, [text.itemTitle]);
  useEffect(() => {
    let current = true;
    fetchOwnWant(id)
      .then((answer) => current && setItem(answer ?? 'failed'))
      .catch(() => current && setItem('failed'));
    return () => {
      current = false;
    };
  }, [id]);

  const loaded = item !== null && item !== 'missing' && item !== 'failed' ? item : null;
  const cancel = async () => {
    setBusy(true);
    const done = await cancelOwnWant(id).catch(() => false);
    if (done) window.location.assign(localizedPath(locale, '/requests'));
    else {
      setBusy(false);
      setAsking(false);
    }
  };
  const nowDoing = loaded?.now_doing ? (copy.soon.want.nowDoingOptions[loaded.now_doing as keyof typeof copy.soon.want.nowDoingOptions] ?? loaded.now_doing) : null;

  return (
    <div data-request data-bands>
      <Stage className={`${BAND} ${UNDER_BAR} pb-14 md:pb-20`}>
        <div className={`${WIDE} grid gap-10 md:grid-cols-12 md:gap-x-6`}>
          <div className="md:col-span-6">
            <Link to="/requests" reloadDocument className={STAGE_LINK}>
              <ArrowLeft aria-hidden="true" size={18} />
              {text.back}
            </Link>
            {/* 題は、書いた物そのもの。届くまでは、画面の名前を出す。狭い画面では、3行分の場所を先に取る（下の板が動かないように） */}
            <h1 data-request-title aria-busy={item === null} className="mt-4 flex min-h-[126px] items-end md:min-h-0">
              <span className="line-clamp-3 text-hero-sm font-bold whitespace-pre-wrap wrap-anywhere md:line-clamp-4 md:text-display-sm">{loaded ? loaded.want : item === 'missing' ? text.missing.title : text.title}</span>
            </h1>
            <p data-request-sent className="mt-4 min-h-8 text-read text-site-stage-fg-2">
              {loaded ? copy.site.hub.wants.sent(dayText(loaded.created_day, locale)) : item === 'missing' ? text.missing.body : ''}
            </p>
            {item === 'failed' && (
              <p role="alert" className="text-read text-site-stage-fg-2">
                {copy.site.hub.wants.failed}
              </p>
            )}
          </div>
          {/* 進み具合：ガラスの板。ふちで、うしろの光が曲がって見える（効くブラウザだけ） */}
          {item !== 'missing' && (
            <section ref={panel} data-request-status={loaded?.status} className="glass rounded-picture p-6 md:col-span-6 md:p-8 xl:col-span-5 xl:col-start-8">
              <h2 className="text-subhead font-bold text-site-stage-fg">{text.steps.title}</h2>
              <Steps item={loaded} />
            </section>
          )}
        </div>
      </Stage>

      <div className={`${WIDE} grid min-h-[70dvh] content-start gap-14 py-12 text-site-fg md:grid-cols-12 md:gap-x-6 md:py-20`}>
        {loaded && (
          <>
            <div className="md:col-span-5">
              <section data-request-reply>
                <h2 className={HEADING}>{text.reply.title}</h2>
                {loaded.reply ? (
                  <div className="mt-6 rounded-picture bg-site-field p-6 md:mt-8 md:p-8">
                    <p className="text-read whitespace-pre-wrap wrap-anywhere text-site-fg">{loaded.reply}</p>
                    {loaded.reply_day && <p className="mt-4 text-small text-site-fg-2">{text.reply.day(dayText(loaded.reply_day, locale))}</p>}
                  </div>
                ) : (
                  <p className="mt-6 text-read text-site-fg-2 md:mt-8">{text.reply.none}</p>
                )}
              </section>
              <p className="mt-10 max-w-[30em] text-small text-site-fg-2">{copy.site.landing.status.body}</p>
            </div>
            <div className="md:col-span-7">
              <section>
                <h2 className={HEADING}>{text.details.title}</h2>
                <dl className="mt-6 border-b border-site-line-2 md:mt-8">
                  <Row label={text.details.want}>{loaded.want}</Row>
                  <Row label={text.details.why}>{loaded.why ?? text.details.none}</Row>
                  <Row label={text.details.now}>{nowDoing ?? text.details.none}</Row>
                  <Row label={text.details.price}>{loaded.price_yen === null ? text.details.none : copy.wants.yen(loaded.price_yen)}</Row>
                  <Row label={text.details.x}>{loaded.x_handle ? `@${loaded.x_handle}` : text.details.none}</Row>
                </dl>
                {asking ? (
                  <p className="mt-4 flex flex-wrap items-center gap-x-4 text-body text-site-fg-2">
                    <span role="status">{copy.site.hub.wants.cancelAsk}</span>
                    <button type="button" disabled={busy} onClick={() => void cancel()} className={`${TEXT_BUTTON} font-semibold text-site-fg underline disabled:opacity-60`}>
                      {copy.site.hub.wants.cancelYes}
                    </button>
                    <button type="button" disabled={busy} onClick={() => setAsking(false)} className={TEXT_BUTTON}>
                      {copy.site.hub.wants.cancelNo}
                    </button>
                  </p>
                ) : (
                  <button type="button" data-request-cancel onClick={() => setAsking(true)} className={`${TEXT_BUTTON} mt-4`}>
                    {copy.site.hub.wants.cancel}
                  </button>
                )}
              </section>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
