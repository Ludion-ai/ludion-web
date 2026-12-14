import { ArrowUpRight, Eye, MessageSquare, Send } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import { Link } from 'react-router';
import { Composer } from '../../components/Composer';
import { StudioImage } from '../../components/made/StudioImage';
import { WantItem, dayText } from '../../components/WantItem';
import { WORK } from '../../components/Work';
import { useCopy, useLocale } from '../../hooks/useCopy';
import { useMe } from '../../hooks/useMe';
import { useOwnWants } from '../../hooks/useOwnWants';
import { usePageData } from '../../hooks/usePageData';
import { eventsOf, type WantEvent } from '../../lib/events';
import { MADE } from '../../made';
import { Shelf } from './LandingPage';

/** モバイルのハブに出す、頼んだ物の数（新しい順。残りは「すべて見る」から）。 */
const HUB_WANTS = 3;
/** PC のハブに出す、起きたことの数（新しい順）。 */
const HUB_EVENTS = 6;
const EVENT_ICON = { sent: Send, status: Eye, reply: MessageSquare } as const;
const HEAD = 'flex items-center justify-between gap-4';
const HEAD_TITLE = 'text-subhead font-bold text-site-fg';

/**
 * ログインした人の場所（ハブ。DESIGN002。DESIGN005 で、書く欄だけを主役にした）。
 * - いちばん上：あいさつ、問い、書く欄（このページで1つだけの、目立つ物）。
 * - PC：本人の頼んだ物は、左の列にいつも出ている。だから、ここには「起きたこと」（伝えた、進み具合が変わった、返事が届いた）を出す。
 * - モバイル：左の列がないので、頼んだ物の新しい3件を、幅いっぱいの行で出す（進み具合と、返事の有無も行に出る）。
 * - その下に、作られた物（絵と名前だけ）と、棚。白い板は重ねず、見出しと細い線で区切る。
 * 頼んだ物は、骨組みが1回だけ読む（hooks/useOwnWants）。読みこむまで、下の段は場所だけ取って隠す（届いて伸びても、見えている物が動かない）。
 * 本人の記録だけを出す。まだ何も頼んでいない人には、空の履歴も、仮の工程も描かない。
 */
export function HubPage() {
  const copy = useCopy();
  const locale = useLocale();
  const text = copy.site.hub;
  const page = usePageData();
  const products = page?.kind === 'hub' ? page.products : [];
  const { user } = useMe();
  const wants = useOwnWants();
  useEffect(() => {
    document.title = text.pageTitle;
  }, [text.pageTitle]);

  const list = Array.isArray(wants) ? wants : [];
  const events = useMemo(() => eventsOf(Array.isArray(wants) ? wants : []), [wants]);
  const say = (event: WantEvent) => (event.kind === 'sent' ? text.feed.sent(event.want) : event.kind === 'reply' ? text.feed.reply(event.want) : text.feed.status(event.want, text.wants.status[event.status]));

  return (
    <div data-hub data-work data-loading={wants === null ? '' : undefined} className={`${WORK} home`}>
      <section data-hub-top>
        <p data-hello className="truncate text-body font-semibold text-site-fg-3">
          {text.hello(user ? (user.display_name ?? user.handle) : null)}
        </p>
        <h1 className="home-question">{copy.site.studio.begin}</h1>
        <Composer className="studio-composer" />
        <p className="studio-hint">{copy.site.studio.accepting}</p>
      </section>

      <div className="home-records">
        {/* 頼んだ物。モバイルでは新しい3件。PC では、左の列が同じ物を出すので、まだない、読めなかったときだけ、ここで言う */}
        <section data-wants aria-labelledby="hub-wants" aria-busy={wants === null} className={list.length > 0 ? 'lg:hidden' : ''}>
          <div className={HEAD}>
            <h2 id="hub-wants" className={HEAD_TITLE}>
              {text.wants.title}
            </h2>
            {list.length > 0 && (
              <Link to="/requests" reloadDocument data-wants-all className="studio-more">
                {text.allShort}
                <span className="sr-only">（{text.wants.title}）</span>
              </Link>
            )}
          </div>
          {wants === 'failed' ? (
            <p role="alert" className="mt-2 text-body text-site-fg-2">
              {text.wants.failed}
            </p>
          ) : list.length === 0 ? (
            wants !== null && (
              <p data-wants-empty className="mt-2 text-body text-site-fg-3">
                {text.wants.empty}
              </p>
            )
          ) : (
            <ul className="home-wants">
              {list.slice(0, HUB_WANTS).map((item) => (
                <WantItem key={item.id} item={item} />
              ))}
            </ul>
          )}
        </section>

        {/* PC：起きたこと。本人の記録だけ */}
        {events.length > 0 && (
          <section data-hub-feed aria-labelledby="hub-feed" className="hidden lg:block">
            <div className={HEAD}>
              <h2 id="hub-feed" className={HEAD_TITLE}>
                {text.feed.title}
              </h2>
              <Link to="/requests" reloadDocument className="studio-more">
                {text.allShort}
                <span className="sr-only">（{text.wants.title}）</span>
              </Link>
            </div>
            <ol className="mt-1">
              {events.slice(0, HUB_EVENTS).map((event) => {
                const Icon = EVENT_ICON[event.kind];
                return (
                  <li key={event.key} data-event={event.kind} className="border-t border-site-line-2">
                    <Link to={`/requests/${event.id}`} reloadDocument className="group flex min-h-14 items-center gap-4 py-3">
                      <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-site-field text-site-fg-3">
                        <Icon size={16} />
                      </span>
                      <span className="min-w-0 flex-1 truncate text-body text-site-fg group-hover:underline">{say(event)}</span>
                      <span className="shrink-0 text-small text-site-fg-2 tabular-nums">{dayText(event.day, locale)}</span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          </section>
        )}
      </div>

      <div className="home-notes">
        {/* 作られた物。絵と名前だけ。押すと、その1件（形、基板、部品）へ */}
        <section data-made aria-labelledby="hub-made">
          <div className={HEAD}>
            <h2 id="hub-made" className={HEAD_TITLE}>
              {copy.site.made.crumb}
            </h2>
            <Link to="/made" reloadDocument data-made-all className="studio-more">
              {text.allShort}
              <span className="sr-only">（{copy.site.made.crumb}）</span>
              <ArrowUpRight aria-hidden="true" size={16} />
            </Link>
          </div>
          <ul className="home-made">
            {MADE.map(({ slug }) => (
              <li key={slug}>
                <Link to={`/made/${slug}`} reloadDocument className="group block">
                  <StudioImage slug={slug} sizes="(min-width: 1024px) 200px, 40vw" decorative />
                  <span className="mt-1 block text-body font-semibold text-site-fg group-hover:underline">{copy.site.made.items[slug].name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <Shelf products={products} />

        <p className="home-welcome">
          <Link to="/welcome" reloadDocument className="studio-more">
            {text.welcome}
            <ArrowUpRight aria-hidden="true" size={16} />
          </Link>
        </p>
      </div>
    </div>
  );
}
