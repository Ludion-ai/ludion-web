import { Eye, MessageSquare, Send } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Composer } from '../../components/Composer';
import { Stage } from '../../components/Stage';
import { TEXT_BUTTON, WantItem, dayText } from '../../components/WantItem';
import { PANEL, PANEL_PC, PANEL_TITLE, SWIPE, WORK, WORK_TITLE } from '../../components/Work';
import { useCopy, useLocale } from '../../hooks/useCopy';
import { useMe } from '../../hooks/useMe';
import { usePageData } from '../../hooks/usePageData';
import { eventsOf, type WantEvent } from '../../lib/events';
import { WANT_STATUSES, fetchOwnWants, type OwnWant } from '../../lib/want';
import { MADE } from '../../made';
import { Phrases } from './LandingPage';

/** ハブに出す、頼んだ物の数（新しい順。残りは「すべて見る」から）。 */
const HUB_WANTS = 5;
/** 「起きたこと」に出す数（新しい順）。 */
const HUB_EVENTS = 8;
// ハブの下の半分（起きたこと、作られた物、棚）は、768px から2列に置く。だから、幅いっぱいの面と、横に送る並びは、767px まで
const SHEET_MD = '-mx-6 bg-site-bg px-6 md:mx-0 md:rounded-picture md:shadow-card';
const PANEL_MD = 'md:rounded-picture md:bg-site-bg md:shadow-card';
const SWIPE_MD = '-mx-6 flex snap-x scroll-px-6 gap-3 overflow-x-auto px-6 pb-2 md:mx-0 md:block md:px-0 md:pb-0';
const MORE = 'inline-flex h-11 shrink-0 items-center rounded-key text-body font-semibold text-site-fg hover:underline';
const EVENT_ICON = { sent: Send, status: Eye, reply: MessageSquare } as const;

/** 進み具合の流れ（横）。起きた所までを塗る。at が -1 なら、どれも塗らない（まだ何も頼んでいないときの見本）。 */
function Track({ at }: { at: number }) {
  const status = useCopy().site.hub.wants.status;
  return (
    <ol data-hub-track className="mt-5 grid grid-cols-5">
      {WANT_STATUSES.map((step, index) => {
        const reached = index <= at;
        return (
          <li key={step} data-reached={reached ? '' : undefined} aria-current={index === at ? 'step' : undefined} className="relative flex flex-col items-center gap-2 text-center">
            {index > 0 && <span aria-hidden="true" className={`absolute top-[9px] right-1/2 h-0.5 w-full ${reached ? 'bg-site-fg' : 'bg-site-key'}`} />}
            <span aria-hidden="true" className={`relative grid size-5 place-items-center rounded-full border-2 ${reached ? 'border-site-fg bg-site-fg' : 'border-site-key bg-site-bg'}`}>
              {index === at && <span className="size-1.5 rounded-full bg-site-bg" />}
            </span>
            <span className={`text-small ${reached ? 'font-bold text-site-fg' : 'text-site-fg-2'}`}>{status[step]}</span>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * ログインした人の場所（ハブ。DESIGN002。DESIGN004 で、PC とモバイルを別の形にした）。
 * ここでしか分からないこと：いちばん新しい物の今と、その人に起きたこと（伝えた、進み具合が変わった、返事が届いた。本人の記録からだけ作る）。
 * - PC（1024px から）：3つの列。左に頼んだ物、真ん中に書く欄、いちばん新しい物、起きたこと、右に作られた物。
 * - モバイル：1列。書く欄、頼んだ物（横に送るカード）、起きたこと（幅いっぱいの行）、作られた物（横に送る絵）。
 *   768px から（タブレット）は、起きたことと、作られた物を、2列に並べる（起きたことが届いて伸びても、横の物が動かない）。
 * HTML は人でも端末でも変えない。並びは CSS で替える。DOM の順は、モバイルの見える順（Tab の順も、これ）。PC では、同じ物を列に置く。
 * 頼んだ物は、新しい5件まで（残りは「すべて見る」から）。名前は /api/me、頼んだ物は /api/account/wants を、載った後に読む。
 * ほかの人の頼んだ物、数、まだ起きていない工程は出さない。
 */
export function HubPage() {
  const copy = useCopy();
  const locale = useLocale();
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

  const list = Array.isArray(wants) ? wants : [];
  const latest = list[0];
  const events = useMemo(() => eventsOf(Array.isArray(wants) ? wants : []), [wants]);
  const say = (event: WantEvent) => (event.kind === 'sent' ? text.feed.sent(event.want) : event.kind === 'reply' ? text.feed.reply(event.want) : text.feed.status(event.want, text.wants.status[event.status]));

  return (
    <div data-hub data-work className={`${WORK} grid gap-6 md:grid-cols-2 md:items-start lg:grid-cols-12 lg:grid-rows-[auto_auto_1fr]`}>
      {/* 書きこむ所：暗い舞台の板。ガラスの欄は、この上でだけ使う */}
      <Stage data-hub-top className="min-w-0 rounded-picture px-6 py-7 md:col-span-2 md:px-8 lg:col-span-6 lg:col-start-4 lg:row-start-1">
        {/* 名前は、載った後に入る。先に1行分の場所を取り、入っても下が動かないようにする */}
        <p data-hello className="min-h-8 text-read text-site-stage-fg-2">
          {text.hello(user ? (user.display_name ?? user.handle) : null)}
        </p>
        <h1 className={`${WORK_TITLE} mt-1`}>
          <Phrases phrases={text.title} />
        </h1>
        <Composer className="mt-5 w-full" />
        <p className="mt-4 text-small text-site-stage-fg-2">{copy.site.make.kept}</p>
      </Stage>

      {/* 頼んだ物。PC：左の柱に詰めた行。モバイル：横に送るカード。読みこむ前から場所を取る */}
      <section data-wants aria-busy={wants === null} className={`min-w-0 md:col-span-2 lg:col-span-3 lg:col-start-1 lg:row-span-3 lg:row-start-1 lg:p-4 ${PANEL_PC}`}>
        <div className="flex items-center justify-between gap-4 lg:px-3">
          <h2 className={PANEL_TITLE}>{text.wants.title}</h2>
          <Link to="/requests" reloadDocument data-wants-all className={MORE}>
            {text.allShort}
            <span className="sr-only">（{text.wants.title}）</span>
          </Link>
        </div>
        <div className="mt-1 min-h-[148px] lg:min-h-[96px]">
          {wants === 'failed' ? (
            <p role="alert" className="py-3 text-body text-site-fg-2 lg:px-3">
              {text.wants.failed}
            </p>
          ) : wants === null ? null : list.length === 0 ? (
            <p data-wants-empty className="py-3 text-body text-site-fg-2 lg:px-3">
              {text.wants.empty}
            </p>
          ) : (
            <ul className={SWIPE}>
              {list.slice(0, HUB_WANTS).map((item) => (
                <WantItem key={item.id} card item={item} />
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* いちばん新しい物の今（PC だけ。モバイルでは、上のカードが同じことを見せる）。まだ何も頼んでいないときは、段の名前だけを、塗らずに見せる */}
      <section data-hub-focus aria-busy={wants === null} className={`${PANEL} hidden min-h-[236px] min-w-0 p-6 lg:col-span-6 lg:col-start-4 lg:row-start-2 lg:block`}>
        <h2 className="text-body font-semibold text-site-fg-3">{text.focus.title}</h2>
        {wants !== null && wants !== 'failed' && (
          <>
            {latest ? (
              <Link to={`/requests/${latest.id}`} reloadDocument className="mt-1 block rounded-key hover:underline">
                <span className="line-clamp-2 text-title font-bold whitespace-pre-wrap wrap-anywhere text-site-fg">{latest.want}</span>
              </Link>
            ) : (
              <p className="mt-1 text-subhead font-bold text-site-fg">{text.focus.preview}</p>
            )}
            <Track at={latest ? Math.max(0, WANT_STATUSES.indexOf(latest.status)) : -1} />
            {latest && (
              <p className="mt-5 flex flex-wrap items-center justify-between gap-x-6 text-body text-site-fg-3">
                <span data-hub-reply={latest.reply_day ? 'yes' : 'no'}>{latest.reply_day ? text.focus.replied : text.focus.noReply}</span>
                <Link to={`/requests/${latest.id}`} reloadDocument className={MORE}>
                  {text.focus.open}
                </Link>
              </p>
            )}
          </>
        )}
      </section>

      {/* 起きたこと。本人の記録だけ。PC：白い板。モバイル：幅いっぱいの行 */}
      <section data-hub-feed aria-busy={wants === null} className={`min-w-0 ${SHEET_MD} py-5 md:p-6 lg:col-span-6 lg:col-start-4 lg:row-start-3`}>
        <h2 className={PANEL_TITLE}>{text.feed.title}</h2>
        <div className="mt-2 min-h-[168px]">
          {wants !== null && wants !== 'failed' && events.length === 0 && (
            <p data-feed-empty className="py-3 text-body text-site-fg-2">
              {text.feed.empty}
            </p>
          )}
          <ol>
            {events.slice(0, HUB_EVENTS).map((event) => {
              const Icon = EVENT_ICON[event.kind];
              return (
                <li key={event.key} data-event={event.kind} className="border-b border-site-line-2 last:border-b-0">
                  <Link to={`/requests/${event.id}`} reloadDocument className="group flex min-h-14 items-start gap-3 py-3">
                    <span aria-hidden="true" className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-site-key text-site-fg">
                      <Icon size={16} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-body wrap-anywhere text-site-fg group-hover:underline">{say(event)}</span>
                      <span className="mt-0.5 block text-small text-site-fg-2">{dayText(event.day, locale)}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </div>
        <p className="mt-3 border-t border-site-line-2 pt-3 text-small text-site-fg-2">{copy.site.landing.status.body}</p>
      </section>

      <div className="grid min-w-0 gap-6 lg:col-span-3 lg:col-start-10 lg:row-span-3 lg:row-start-1">
        {/* 作られた物。押すと、その1件のページへ（形、基板、部品を見られる）。PC：縦の行。モバイル：横に送る絵 */}
        <section data-made className={`min-w-0 md:p-4 ${PANEL_MD}`}>
          <div className="flex items-center justify-between gap-4 md:px-2">
            <h2 className={PANEL_TITLE}>{copy.site.made.crumb}</h2>
            <Link to="/made" reloadDocument data-made-all className={MORE}>
              {text.allShort}
              <span className="sr-only">（{copy.site.made.crumb}）</span>
            </Link>
          </div>
          <ul className={`${SWIPE_MD} mt-1`}>
            {MADE.map((item) => {
              const cover = item.pictures.find((picture) => picture.name === item.cover) ?? item.pictures[0];
              return (
                <li key={item.slug} className="w-[62%] max-w-[260px] shrink-0 snap-start md:w-auto md:max-w-none">
                  <Link to={`/made/${item.slug}`} reloadDocument className="group press block rounded-card md:flex md:items-center md:gap-3 md:rounded-control md:p-2 md:hover:bg-site-hover">
                    <span className="block shrink-0 overflow-hidden rounded-card bg-site-studio md:w-20 md:rounded-key">
                      <img src={`/site/${cover.name}-480.webp`} alt="" width={1200} height={832} loading="lazy" decoding="async" className="block h-auto w-full" />
                    </span>
                    <span className="mt-2 block min-w-0 md:mt-0">
                      <span className="block text-body font-semibold text-site-fg group-hover:underline">{copy.site.made.items[item.slug].name}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>

        {products.length > 0 && (
          <section data-shelf className={`${SHEET_MD} py-5 md:p-6`}>
            <div className="flex items-center justify-between gap-4">
              <h2 className={PANEL_TITLE}>{copy.site.landing.shelf.title}</h2>
              <Link to="/products" reloadDocument className={MORE}>
                {copy.site.landing.shelf.all}
              </Link>
            </div>
            <ul className="mt-1">
              {products.map((product) => (
                <li key={product.id} className="border-b border-site-line-2 last:border-b-0">
                  <Link to={`/products/${product.id}`} reloadDocument className="group flex min-h-12 items-baseline justify-between gap-4 py-3">
                    <span className="min-w-0 text-body font-semibold wrap-anywhere text-site-fg group-hover:underline">{product.name}</span>
                    {product.price_yen !== null && <span className="shrink-0 text-body text-site-fg-2">{copy.site.products.price(product.price_yen)}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="text-center md:text-left">
          <Link to="/welcome" reloadDocument className={TEXT_BUTTON}>
            {text.welcome}
          </Link>
        </p>
      </div>
    </div>
  );
}
