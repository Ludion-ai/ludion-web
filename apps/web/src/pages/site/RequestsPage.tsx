import { ArrowLeft, MessageSquare } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { TEXT_BUTTON, WantItem, dayText } from '../../components/WantItem';
import { PANEL_TITLE, Tabs, WORK, WORK_TITLE } from '../../components/Work';
import { useCopy, useLocale } from '../../hooks/useCopy';
import { useLens } from '../../hooks/useLens';
import { useWide } from '../../hooks/useWide';
import { localizedPath } from '../../i18n';
import { WANT_STATUSES, cancelOwnWant, fetchOwnWant, fetchOwnWants, type OwnWant, type OwnWantDetail } from '../../lib/want';

const CRUMB = 'inline-flex h-11 items-center gap-2 rounded-key text-body font-semibold text-site-fg-3 hover:text-site-fg';
const SOLID_BUTTON = 'press inline-flex h-12 items-center rounded-chip bg-site-fg px-6 text-body font-semibold text-site-bg';
type Filter = 'all' | (typeof WANT_STATUSES)[number];

/** 今の段にだけ実際に記録された日を出す。日がなければ補わない。 */
function Steps({ item, main }: { item: OwnWantDetail; main: boolean }) {
  const panel = useRef<HTMLElement>(null);
  useLens(panel, { bezel: 20, scale: 44, blur: 8 });
  const Sub = main ? 'h2' : 'h3';
  const copy = useCopy();
  const locale = useLocale();
  const text = copy.site.requests.steps;
  const at = Math.max(0, WANT_STATUSES.indexOf(item.status));
  // 今の段になった日。最初の段（受け取った）は、送った日。その先の段は、運営が変えた日が残っているときだけ出す（分からない日を、送った日で埋めない）
  const reachedDay = item.status_day ?? (item.status === 'received' ? item.created_day : null);
  const now = (
    <>
      {text.now}
      {reachedDay && <time dateTime={reachedDay} className="block">{text.day(dayText(reachedDay, locale))}</time>}
    </>
  );
  return (
    <div className="request-track">
      <section ref={panel} data-request-status={item.status} className="glass">
        <Sub className="text-subhead font-bold">{text.title}</Sub>
        <ol data-request-steps>
          {WANT_STATUSES.map((status, index) => (
            <li key={status} data-step={status} data-reached={index <= at ? '' : undefined} aria-current={index === at ? 'step' : undefined}>
              <span aria-hidden="true" />
              <p>{copy.site.hub.wants.status[status]}</p>
              <p>{index === at ? now : index < at ? text.done : text.notYet}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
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

/** 返事を先に読み、進み具合と送信内容を確かめる。自分の物でなければ「見つかりません」。 */
function Detail({ id, main }: { id: string; main: boolean }) {
  const copy = useCopy();
  const locale = useLocale();
  const text = copy.site.requests;
  const [item, setItem] = useState<OwnWantDetail | 'missing' | 'failed' | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cancelFailed, setCancelFailed] = useState(false);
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
      setCancelFailed(true);
    }
  };
  const nowDoing = loaded?.now_doing ? (copy.soon.want.nowDoingOptions[loaded.now_doing as keyof typeof copy.soon.want.nowDoingOptions] ?? loaded.now_doing) : null;
  const Title = main ? 'h1' : 'h2';
  const Sub = main ? 'h2' : 'h3';

  return (
    <div data-request-detail={id} aria-busy={item === null}>
      <div className="request-head">
        <Title data-request-title>
          {loaded ? loaded.want : item === 'missing' ? text.missing.title : text.title}
        </Title>
        <p data-request-sent>
          {loaded ? copy.site.hub.wants.sent(dayText(loaded.created_day, locale)) : item === 'missing' ? text.missing.body : ''}
        </p>
        {item === 'failed' && <p role="alert">{copy.site.hub.wants.failed}</p>}
      </div>
      {loaded && (
        <>
          <section data-request-reply>
            <Sub className={`${PANEL_TITLE} flex items-center gap-2`}>
              <MessageSquare aria-hidden="true" size={18} />{text.reply.title}
            </Sub>
            {loaded.reply ? (
              <>
                <p className="mt-3 text-read whitespace-pre-wrap wrap-anywhere">{loaded.reply}</p>
                {loaded.reply_day && <p className="mt-2 text-meta text-site-fg-3">{text.reply.day(dayText(loaded.reply_day, locale))}</p>}
              </>
            ) : (
              <p className="mt-2 text-body text-site-fg-3">{text.reply.none}</p>
            )}
          </section>
          <Steps item={loaded} main={main} />
          <section data-request-info>
            <Sub className={PANEL_TITLE}>{text.details.title}</Sub>
            <dl className="mt-2">
              <Row label={text.details.want}>{loaded.want}</Row>
              {loaded.why && <Row label={text.details.why}>{loaded.why}</Row>}
              {nowDoing && <Row label={text.details.now}>{nowDoing}</Row>}
              {loaded.price_yen !== null && <Row label={text.details.price}>{copy.wants.yen(loaded.price_yen)}</Row>}
              {loaded.x_handle && <Row label={text.details.x}>{`@${loaded.x_handle}`}</Row>}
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
                <button type="button" data-request-cancel onClick={() => { setCancelFailed(false); setAsking(true); }} className={TEXT_BUTTON}>
                  {copy.site.hub.wants.cancel}
                </button>
              </p>
            )}
            {cancelFailed && <p role="alert" className="text-body">{copy.site.studio.cancelFailed}</p>}
          </section>
          <p className="request-policy">{copy.site.landing.status.body}</p>
        </>
      )}
    </div>
  );
}

/**
 * 頼んだ物（DESIGN003。DESIGN004 で、PC とモバイルを別の形にした）。本人だけの画面（Worker が、ログインしていない人をログインへ送る）。
 * - PC（1024px から）：左に一覧、右に中身。一覧（/requests）では、いちばん新しい物の中身が右に出る。行を押すと、その物の住所（/requests/:id）へ移り、同じ並びで出る。
 * - モバイル：一覧（幅いっぱいの行）と、1件のページを、行き来する。1件のページに、一覧は出さない。
 * HTML には、だれの物も入れない。載った後に /api/account/wants で読む。並びは CSS で替える（HTML は端末で変えない）。
 */
export function RequestsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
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
  const openId = id ?? (wide ? shown[0]?.id : undefined);
  const changeFilter = (next: Filter) => {
    setFilter(next);
    if (!id || next === 'all') return;
    const first = list.find((row) => row.status === next);
    if (first && !list.some((row) => row.id === id && row.status === next)) {
      void navigate(`/requests/${first.id}`, { replace: true });
    }
  };
  const pane = useRef<HTMLDivElement>(null);
  const previousId = useRef(id);
  useEffect(() => {
    if (previousId.current === id) return;
    const from = previousId.current;
    previousId.current = id;
    window.scrollTo(0, 0);
    if (!wide) {
      const target = id ? pane.current?.querySelector('a') : document.querySelector<HTMLAnchorElement>(`[data-want-open][href$="/${CSS.escape(from ?? '')}"]`);
      target?.focus();
    }
  }, [id, wide]);
  const Heading = id ? 'h2' : 'h1';

  return (
    <div {...(id ? { 'data-request': '' } : { 'data-requests': '' })} data-work className={`${WORK} request-desk`}>
      {/* 一覧。1件のページでは、PC でだけ出す */}
      <div data-requests-list className={`min-w-0 ${id ? 'hidden lg:block' : ''}`}>
        <Heading className={WORK_TITLE}>{text.title}</Heading>
        <p className="mt-2 text-body text-site-fg-3">{text.lead}</p>
        {/* 進み具合で絞る。届く前から、場所を取る（届いても、下が動かないように） */}
        <div className="request-filters">
          {list.length > 0 && (
            <Tabs
              id="requests"
              label={text.filter.label}
              value={active}
              onChange={changeFilter}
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
        <section data-wants id="requests-panel" role={list.length > 0 ? 'tabpanel' : undefined} aria-labelledby={list.length > 0 ? `requests-tab-${active}` : undefined} aria-busy={wants === null} className="request-list">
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
            <ul>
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
      <div ref={pane} data-requests-pane className={`min-w-0 ${id ? '' : 'hidden lg:block'}`}>
        {id && (
          <Link to="/requests" className={`${CRUMB} lg:hidden`}>
            <ArrowLeft aria-hidden="true" size={18} />
            {text.back}
          </Link>
        )}
        {openId && <Detail key={openId} id={openId} main={Boolean(id)} />}
      </div>
    </div>
  );
}
