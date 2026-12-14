import { ArrowLeft } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Stage } from '../../components/Stage';
import { TEXT_BUTTON, WantItem, dayText } from '../../components/WantItem';
import { PANEL_TITLE, SHEET, Tabs, WORK, WORK_TITLE } from '../../components/Work';
import { useCopy, useLocale } from '../../hooks/useCopy';
import { useLens } from '../../hooks/useLens';
import { useWide } from '../../hooks/useWide';
import { localizedPath } from '../../i18n';
import { WANT_STATUSES, cancelOwnWant, fetchOwnWant, fetchOwnWants, type OwnWant, type OwnWantDetail } from '../../lib/want';

const CRUMB = 'inline-flex h-11 items-center gap-2 rounded-key text-body font-semibold text-site-fg-3 hover:text-site-fg';
const SOLID_BUTTON = 'press inline-flex h-12 items-center rounded-chip bg-site-fg px-6 text-body font-semibold text-site-bg';
type Filter = 'all' | (typeof WANT_STATUSES)[number];

/**
 * 進み具合の流れ（暗い舞台の上の、ガラスの板の中）。起きた所までを塗る。今の段にだけ、その段になった日を出す（まだ起きていない段に、日や見こみは出さない）。
 * 届く前（item が null）は、どの段も塗らずに、同じ大きさで出す（届いても、画面が動かないように）。
 * 並べ方：ふだんは縦。広い PC（1280px から）では横（板が低くなり、返事と中身が、最初の画面に入る）。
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
    <ol data-request-steps aria-busy={item === null} className="mt-6 xl:grid xl:grid-cols-5">
      {WANT_STATUSES.map((status, index) => {
        const reached = index <= at;
        const current = index === at;
        return (
          <li key={status} data-step={status} data-reached={reached ? '' : undefined} aria-current={current ? 'step' : undefined} className="relative flex gap-4 pb-7 last:pb-0 xl:flex-col xl:gap-3 xl:pr-2 xl:pb-0">
            {/* 段をつなぐ線。済んだ所までを明るく */}
            {index < WANT_STATUSES.length - 1 && <span aria-hidden="true" className={`absolute top-6 bottom-0 left-[11px] w-0.5 xl:top-[11px] xl:right-0 xl:bottom-auto xl:left-6 xl:h-0.5 xl:w-auto ${index < at ? 'bg-site-stage-fg' : 'bg-site-stage-fg/20'}`} />}
            <span aria-hidden="true" className={`relative mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border-2 ${reached ? 'border-site-stage-fg bg-site-stage-fg' : 'border-site-stage-fg/40'}`}>
              {current && <span className="size-2 rounded-full bg-site-stage" />}
            </span>
            <div className="min-w-0">
              <p className={`text-subhead text-site-stage-fg xl:text-small ${reached ? 'font-bold' : ''}`}>{copy.site.hub.wants.status[status]}</p>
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
    <div className="border-t border-site-line-2 py-3 first:border-t-0">
      <dt className="text-small text-site-fg-2">{label}</dt>
      <dd className="mt-1 text-body whitespace-pre-wrap wrap-anywhere text-site-fg">{children}</dd>
    </div>
  );
}

/**
 * 頼んだ物の1件の中身。暗い舞台の板に、書いた物と、進み具合の流れ（ガラスの板）。その下に、運営からの返事と、伝えた中身。
 * 中身は、載った後に /api/account/wants/:id で読む。自分の物でなければ「見つかりません」。
 * 読みこむ前から、板の高さと下の場所を取る（届いても、画面が動かないように）。
 * main は、このページの主役か（1件のページ）、一覧の横に出した物か（題の段を1つ下げる）。
 */
function Detail({ id, main }: { id: string; main: boolean }) {
  const copy = useCopy();
  const locale = useLocale();
  const text = copy.site.requests;
  const [item, setItem] = useState<OwnWantDetail | 'missing' | 'failed' | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const panel = useRef<HTMLElement>(null);
  useLens(panel, { bezel: 20, scale: 44, blur: 8 });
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
  const Title = main ? 'h1' : 'h2';
  const Sub = main ? 'h2' : 'h3';

  return (
    <div data-request-detail={id}>
      <Stage className="rounded-picture p-6 md:p-8">
        {/* 題は、書いた物そのもの。届くまでは、画面の名前を出す。3行分の場所を先に取る（下の板が動かないように） */}
        <Title data-request-title aria-busy={item === null} className="flex min-h-[126px] items-end">
          <span className="line-clamp-3 text-hero-sm font-bold whitespace-pre-wrap wrap-anywhere">{loaded ? loaded.want : item === 'missing' ? text.missing.title : text.title}</span>
        </Title>
        <p data-request-sent className="mt-3 min-h-8 text-read text-site-stage-fg-2">
          {loaded ? copy.site.hub.wants.sent(dayText(loaded.created_day, locale)) : item === 'missing' ? text.missing.body : ''}
        </p>
        {item === 'failed' && (
          <p role="alert" className="text-read text-site-stage-fg-2">
            {copy.site.hub.wants.failed}
          </p>
        )}
        {/* 進み具合：ガラスの板。ふちで、うしろの光が曲がって見える（効くブラウザだけ） */}
        {item !== 'missing' && (
          <section ref={panel} data-request-status={loaded?.status} className="glass mt-6 rounded-picture p-6 md:p-8">
            <Sub className="text-subhead font-bold text-site-stage-fg">{text.steps.title}</Sub>
            <Steps item={loaded} />
          </section>
        )}
      </Stage>

      {/* 運営からの返事と、伝えた中身。モバイル：幅いっぱいの面を縦に。PC：2つの板を横に。届く前から、場所を取る */}
      <div className="mt-6 grid min-h-[40dvh] content-start gap-6 lg:grid-cols-2 lg:items-start">
        {loaded && (
          <>
            <section data-request-reply className={`${SHEET} py-6 lg:p-6`}>
              <Sub className={PANEL_TITLE}>{text.reply.title}</Sub>
              {loaded.reply ? (
                <>
                  <p className="mt-3 text-read whitespace-pre-wrap wrap-anywhere text-site-fg">{loaded.reply}</p>
                  {loaded.reply_day && <p className="mt-3 text-small text-site-fg-2">{text.reply.day(dayText(loaded.reply_day, locale))}</p>}
                </>
              ) : (
                <p className="mt-3 text-body text-site-fg-2">{text.reply.none}</p>
              )}
              <p className="mt-4 border-t border-site-line-2 pt-4 text-small text-site-fg-2">{copy.site.landing.status.body}</p>
            </section>
            <section className={`${SHEET} py-6 lg:p-6`}>
              <Sub className={PANEL_TITLE}>{text.details.title}</Sub>
              <dl className="mt-2">
                <Row label={text.details.want}>{loaded.want}</Row>
                <Row label={text.details.why}>{loaded.why ?? text.details.none}</Row>
                <Row label={text.details.now}>{nowDoing ?? text.details.none}</Row>
                <Row label={text.details.price}>{loaded.price_yen === null ? text.details.none : copy.wants.yen(loaded.price_yen)}</Row>
                <Row label={text.details.x}>{loaded.x_handle ? `@${loaded.x_handle}` : text.details.none}</Row>
              </dl>
              {asking ? (
                <p className="mt-2 flex flex-wrap items-center gap-x-4 border-t border-site-line-2 pt-2 text-body text-site-fg-2">
                  <span role="status">{copy.site.hub.wants.cancelAsk}</span>
                  <button type="button" disabled={busy} onClick={() => void cancel()} className={`${TEXT_BUTTON} font-semibold text-site-fg underline disabled:opacity-60`}>
                    {copy.site.hub.wants.cancelYes}
                  </button>
                  <button type="button" disabled={busy} onClick={() => setAsking(false)} className={TEXT_BUTTON}>
                    {copy.site.hub.wants.cancelNo}
                  </button>
                </p>
              ) : (
                <p className="mt-2 border-t border-site-line-2 pt-2">
                  <button type="button" data-request-cancel onClick={() => setAsking(true)} className={TEXT_BUTTON}>
                    {copy.site.hub.wants.cancel}
                  </button>
                </p>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}

/**
 * 頼んだ物（DESIGN003。DESIGN004 で、PC とモバイルを別の形にした）。本人だけの画面（Worker が、ログインしていない人をログインへ送る）。
 * - PC（1024px から）：左に一覧、右に中身。一覧（/requests）では、いちばん新しい物の中身が右に出る。行を押すと、その物の住所（/requests/:id）へ移り、同じ並びで出る。
 * - モバイル：一覧（幅いっぱいの行）と、1件のページを、行き来する。1件のページに、一覧は出さない。
 * HTML には、だれの物も入れない。載った後に /api/account/wants で読む。並びは CSS で替える（HTML は端末で変えない）。
 */
function Desk({ id }: { id?: string }) {
  const copy = useCopy();
  const text = copy.site.requests;
  const wide = useWide();
  const [wants, setWants] = useState<OwnWant[] | null | 'failed'>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const title = id ? text.itemTitle : text.pageTitle;
  useEffect(() => {
    document.title = title;
  }, [title]);
  useEffect(() => {
    let current = true;
    fetchOwnWants()
      .then((list) => current && setWants(list ?? 'failed'))
      .catch(() => current && setWants('failed'));
    return () => {
      current = false;
    };
  }, []);

  const list = Array.isArray(wants) ? wants : [];
  // 絞る段は、自分の物がある段だけ。絞った段の物がなくなったら、全部に戻す
  const present = WANT_STATUSES.filter((status) => list.some((item) => item.status === status));
  const active: Filter = filter === 'all' || present.includes(filter) ? filter : 'all';
  const shown = active === 'all' ? list : list.filter((item) => item.status === active);
  const count = (value: number) => <span className="font-normal tabular-nums">{value}</span>;
  // 右に出す物。1件のページでは、その物。一覧では、PC のときだけ、いちばん新しい物（モバイルでは、読みにも行かない）
  const openId = id ?? (wide ? list[0]?.id : undefined);
  const Heading = id ? 'h2' : 'h1';

  return (
    <div {...(id ? { 'data-request': '' } : { 'data-requests': '' })} data-work className={`${WORK} grid gap-6 lg:grid-cols-12 lg:items-start`}>
      {/* 一覧。1件のページでは、PC でだけ出す */}
      <div data-requests-list className={`min-w-0 lg:sticky lg:top-24 lg:col-span-5 ${id ? 'hidden lg:block' : ''}`}>
        <Heading className={id ? 'text-title font-bold' : WORK_TITLE}>{text.title}</Heading>
        {!id && <p className="mt-2 max-w-[35em] text-read text-site-fg-3">{text.lead}</p>}
        {/* 進み具合で絞る。届く前から、場所を取る（届いても、下が動かないように） */}
        <div className="mt-4 min-h-[52px]">
          {list.length > 0 && (
            <Tabs
              id="requests"
              label={text.filter.label}
              value={active}
              onChange={setFilter}
              tabs={[
                {
                  key: 'all' as Filter,
                  label: (
                    <>
                      {text.filter.all} {count(list.length)}
                    </>
                  ),
                },
                ...present.map((status) => ({
                  key: status as Filter,
                  label: (
                    <>
                      {copy.site.hub.wants.status[status]} {count(list.filter((item) => item.status === status).length)}
                    </>
                  ),
                })),
              ]}
            />
          )}
        </div>
        {/* 読みこむ前から場所を取り、届いても下が大きく動かないようにする */}
        <section data-wants id="requests-panel" role={list.length > 0 ? 'tabpanel' : undefined} aria-labelledby={list.length > 0 ? `requests-tab-${active}` : undefined} aria-busy={wants === null} className={`${SHEET} mt-4 min-h-[50dvh] lg:p-2`}>
          {wants === 'failed' ? (
            <p role="alert" className="px-0 py-6 text-read text-site-fg-2 lg:px-4">
              {copy.site.hub.wants.failed}
            </p>
          ) : wants === null ? null : wants.length === 0 ? (
            <div data-wants-empty className="py-6 lg:px-4">
              <p className="text-read text-site-fg-2">{text.empty}</p>
              <Link to="/make" reloadDocument className={`${SOLID_BUTTON} mt-6`}>
                {text.make}
              </Link>
            </div>
          ) : (
            <ul className="-mx-6 md:-mx-10 lg:mx-0">
              {shown.map((item) => (
                <WantItem key={item.id} item={item} current={item.id === openId} />
              ))}
            </ul>
          )}
        </section>
        {/* いまの状態の文。PC で右に中身が並ぶときは、中身の板が同じ文を出すので、ここには出さない */}
        <p className={`mt-4 text-small text-site-fg-2 ${openId ? 'lg:hidden' : ''}`}>{copy.site.landing.status.body}</p>
      </div>

      {/* 中身。一覧のページでは、PC でだけ出す */}
      <div data-requests-pane className={`min-w-0 lg:col-span-7 ${id ? '' : 'hidden lg:block'}`}>
        {id && (
          <Link to="/requests" reloadDocument className={`${CRUMB} lg:hidden`}>
            <ArrowLeft aria-hidden="true" size={18} />
            {text.back}
          </Link>
        )}
        {openId && <Detail key={openId} id={openId} main={Boolean(id)} />}
      </div>
    </div>
  );
}

export function RequestsPage() {
  return <Desk />;
}

export function RequestPage() {
  const { id = '' } = useParams();
  return <Desk id={id} />;
}
